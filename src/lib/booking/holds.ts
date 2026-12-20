import "server-only";
import { and, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { publish } from "@/lib/realtime/bus";
import { istDayOfWeek, istMinuteOfDay } from "@/lib/time";
import type { FilmFormat, SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import { BookingError } from "./errors";
import { applyDeal, dealFor, priceSeat, type Deal, type PriceRuleLike } from "./pricing";
import { getBookingSettings } from "./settings";

let rulesCache: { at: number; rules: PriceRuleLike[] } | null = null;

export async function getPriceRules(force = false): Promise<PriceRuleLike[]> {
  if (!force && rulesCache && Date.now() - rulesCache.at < 30_000) return rulesCache.rules;
  const rules = (await db
    .select()
    .from(schema.priceRules)
    .where(eq(schema.priceRules.active, true))) as PriceRuleLike[];
  rulesCache = { at: Date.now(), rules };
  return rules;
}
export const invalidatePriceRules = () => {
  rulesCache = null;
};

export async function getShowContext(showId: string) {
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show) throw new BookingError("SHOW_NOT_FOUND", "We couldn't find that show.");
  return show;
}

/** A show that can still be sold: cancelled shows can't be held, booked or changed into. */
export async function getOpenShow(showId: string) {
  const show = await getShowContext(showId);
  if (show.status !== "scheduled")
    throw new BookingError("SHOW_NOT_FOUND", "This show was cancelled.");
  return show;
}

export async function pricesForShow(show: {
  cinemaId: string;
  format: FilmFormat;
  startsAt: Date;
}) {
  const rules = await getPriceRules();
  const ctx = {
    cinemaId: show.cinemaId,
    format: show.format,
    dayOfWeek: istDayOfWeek(show.startsAt),
    minuteOfDay: istMinuteOfDay(show.startsAt),
  };
  const out = {} as Record<SeatCategory, number>;
  for (const c of ["classic", "prime", "recliner", "wheelchair", "companion"] as SeatCategory[]) {
    try {
      out[c] = priceSeat(rules, { ...ctx, category: c });
    } catch {
      out[c] = 0;
    }
  }
  return out;
}

/** The deal running on a show right now, from its live occupancy (booked + held seats). */
export async function currentDeal(show: {
  id: string;
  screenId: string;
  startsAt: Date;
}): Promise<Deal | null> {
  const settings = await getBookingSettings();
  if (!settings.lastMinute.enabled && !settings.quietShow.enabled) return null;
  const rows = await db.execute(sql`
    select (select count(*)::int from booking_seats where show_id = ${show.id} and released_at is null)
         + (select count(*)::int from seat_holds where show_id = ${show.id} and expires_at > now()) as taken,
           (select count(*)::int from seats where screen_id = ${show.screenId} and active) as total`);
  const row = (rows as unknown as { taken: number; total: number }[])[0];
  return dealFor(settings, {
    startsAt: show.startsAt,
    now: new Date(),
    occupancy: row.total ? row.taken / row.total : 0,
  });
}

/** Seat prices for a show with any running deal applied. */
export async function dealPricesForShow(show: {
  id: string;
  screenId: string;
  cinemaId: string;
  format: FilmFormat;
  startsAt: Date;
}) {
  const [base, deal] = await Promise.all([pricesForShow(show), currentDeal(show)]);
  const prices = Object.fromEntries(
    Object.entries(base).map(([c, p]) => [c, applyDeal(p, deal)]),
  ) as Record<SeatCategory, number>;
  return { base, prices, deal };
}

/** Releases expired holds (all shows, or one) and broadcasts the freed seats. */
export async function releaseExpiredHolds(showId?: string) {
  const freed = await db
    .delete(schema.seatHolds)
    .where(
      and(
        lt(schema.seatHolds.expiresAt, new Date()),
        showId ? eq(schema.seatHolds.showId, showId) : undefined,
      ),
    )
    .returning({ showId: schema.seatHolds.showId, seatId: schema.seatHolds.seatId });
  if (!freed.length) return 0;
  const labels = await db
    .select({ id: schema.seats.id, label: schema.seats.label })
    .from(schema.seats)
    .where(
      inArray(
        schema.seats.id,
        freed.map((f) => f.seatId),
      ),
    );
  const labelOf = new Map(labels.map((l) => [l.id, l.label]));
  const byShow = new Map<string, string[]>();
  for (const f of freed)
    (byShow.get(f.showId) ?? byShow.set(f.showId, []).get(f.showId)!).push(f.seatId);
  await Promise.all(
    [...byShow].map(([sid, seatIds]) =>
      publish(`show:${sid}`, {
        type: "seats",
        showId: sid,
        changes: seatIds.map((seatId) => ({
          seatId,
          label: labelOf.get(seatId) ?? "",
          state: "available" as const,
        })),
      }).catch(() => {}),
    ),
  );
  return freed.length;
}

export async function getSeatMap(showId: string, sessionId?: string | null): Promise<SeatMapData> {
  await releaseExpiredHolds(showId);
  const show = await getShowContext(showId);
  const screen = await db.query.screens.findFirst({ where: eq(schema.screens.id, show.screenId) });
  if (!screen) throw new BookingError("SHOW_NOT_FOUND", "Screen missing for show.");
  const [seatRows, holds, booked, { prices, deal }, settings] = await Promise.all([
    db
      .select()
      .from(schema.seats)
      .where(and(eq(schema.seats.screenId, screen.id), eq(schema.seats.active, true))),
    db
      .select()
      .from(schema.seatHolds)
      .where(and(eq(schema.seatHolds.showId, showId), gt(schema.seatHolds.expiresAt, new Date()))),
    db
      .select({ seatId: schema.bookingSeats.seatId })
      .from(schema.bookingSeats)
      .where(and(eq(schema.bookingSeats.showId, showId), isNull(schema.bookingSeats.releasedAt))),
    dealPricesForShow(show),
    getBookingSettings(),
  ]);
  const heldBy = new Map(holds.map((h) => [h.seatId, h]));
  const bookedSet = new Set(booked.map((b) => b.seatId));
  let holdExpiresAt: Date | null = null;

  const seats: SeatMapSeat[] = seatRows.map((s) => {
    const h = heldBy.get(s.id);
    const mine = !!(h && sessionId && h.sessionId === sessionId);
    if (mine && (!holdExpiresAt || h!.expiresAt < holdExpiresAt)) holdExpiresAt = h!.expiresAt;
    const state: SeatMapSeat["state"] = s.blocked
      ? "blocked"
      : bookedSet.has(s.id)
        ? "booked"
        : h
          ? "held"
          : "available";
    return {
      id: s.id,
      label: s.label,
      row: s.row,
      number: s.number,
      category: s.category,
      x: s.x,
      y: s.y,
      pricePaise: prices[s.category],
      state,
      mine,
      pairId: s.pairId,
    };
  });

  const rowsMap = new Map<string, number>();
  for (const s of seats) rowsMap.set(s.row, s.y);
  const categories = (Object.keys(prices) as SeatCategory[])
    .map((category) => {
      const inCat = seats.filter((s) => s.category === category);
      return {
        category,
        pricePaise: prices[category],
        total: inCat.length,
        available: inCat.filter((s) => s.state === "available").length,
      };
    })
    .filter((c) => c.total > 0);

  return {
    showId,
    screen: {
      id: screen.id,
      name: screen.name,
      number: screen.number,
      columns: screen.layout.columns,
      rowCount: screen.layout.rows.length,
      aisles: screen.layout.aisles,
    },
    rows: [...rowsMap].map(([label, y]) => ({ label, y })).sort((a, b) => a.y - b.y),
    seats,
    categories,
    holdExpiresAt: holdExpiresAt ? (holdExpiresAt as Date).toISOString() : null,
    generatedAt: new Date().toISOString(),
    deal,
    maxSeats: settings.maxSeatsPerBooking,
  };
}

export type HoldResult =
  | { ok: true; seatIds: string[]; expiresAt: string }
  | {
      ok: false;
      code: "SEAT_UNAVAILABLE" | "TOO_MANY_SEATS" | "SHOW_STARTED";
      unavailable: string[];
      message: string;
    };

/**
 * Atomically holds seats for a session. Either every requested seat is held or none is.
 * Concurrency is decided by the unique index on (show_id, seat_id): exactly one session wins.
 */
export async function holdSeats(args: {
  showId: string;
  seatIds: string[];
  sessionId: string;
  minutes?: number;
}): Promise<HoldResult> {
  const seatIds = [...new Set(args.seatIds)];
  const show = await getOpenShow(args.showId);
  if (show.startsAt.getTime() < Date.now() - 15 * 60_000)
    return {
      ok: false,
      code: "SHOW_STARTED",
      unavailable: [],
      message: "This show has already started.",
    };
  const settings = await getBookingSettings();
  const max = settings.maxSeatsPerBooking;
  const expiresAt = new Date(Date.now() + (args.minutes ?? settings.holdMinutes) * 60_000);

  try {
    const result = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ seatId: schema.seatHolds.seatId })
        .from(schema.seatHolds)
        .where(
          and(
            eq(schema.seatHolds.showId, args.showId),
            eq(schema.seatHolds.sessionId, args.sessionId),
            gt(schema.seatHolds.expiresAt, new Date()),
          ),
        );
      const total = new Set([...existing.map((e) => e.seatId), ...seatIds]).size;
      if (total > max)
        throw new HoldConflict("TOO_MANY_SEATS", [], `You can book up to ${max} seats at a time.`);

      const seatRows = await tx
        .select({
          id: schema.seats.id,
          label: schema.seats.label,
          blocked: schema.seats.blocked,
          screenId: schema.seats.screenId,
        })
        .from(schema.seats)
        .where(inArray(schema.seats.id, seatIds));
      const bad = seatRows.filter((s) => s.blocked || s.screenId !== show.screenId);
      if (seatRows.length !== seatIds.length || bad.length)
        throw new HoldConflict(
          "SEAT_UNAVAILABLE",
          bad.map((b) => b.label),
          "Some of those seats can't be booked.",
        );
      const labelOf = new Map(seatRows.map((s) => [s.id, s.label]));

      await tx
        .delete(schema.seatHolds)
        .where(
          and(
            eq(schema.seatHolds.showId, args.showId),
            inArray(schema.seatHolds.seatId, seatIds),
            lt(schema.seatHolds.expiresAt, new Date()),
          ),
        );

      const taken = await tx
        .select({ seatId: schema.bookingSeats.seatId })
        .from(schema.bookingSeats)
        .where(
          and(
            eq(schema.bookingSeats.showId, args.showId),
            inArray(schema.bookingSeats.seatId, seatIds),
            isNull(schema.bookingSeats.releasedAt),
          ),
        );
      if (taken.length)
        throw new HoldConflict(
          "SEAT_UNAVAILABLE",
          taken.map((t) => labelOf.get(t.seatId)!),
          "Those seats were just booked.",
        );

      const inserted = await tx
        .insert(schema.seatHolds)
        .values(
          seatIds.map((seatId) => ({
            showId: args.showId,
            seatId,
            sessionId: args.sessionId,
            expiresAt,
          })),
        )
        .onConflictDoUpdate({
          target: [schema.seatHolds.showId, schema.seatHolds.seatId],
          set: { expiresAt },
          setWhere: sql`${schema.seatHolds.sessionId} = ${args.sessionId}`,
        })
        .returning({ seatId: schema.seatHolds.seatId });
      if (inserted.length !== seatIds.length) {
        const won = new Set(inserted.map((i) => i.seatId));
        throw new HoldConflict(
          "SEAT_UNAVAILABLE",
          seatIds.filter((s) => !won.has(s)).map((s) => labelOf.get(s)!),
          "Someone just grabbed those seats.",
        );
      }
      // Re-align all of this session's holds for the show to one expiry.
      await tx
        .update(schema.seatHolds)
        .set({ expiresAt })
        .where(
          and(
            eq(schema.seatHolds.showId, args.showId),
            eq(schema.seatHolds.sessionId, args.sessionId),
          ),
        );
      return seatRows;
    });
    publish(`show:${args.showId}`, {
      type: "seats",
      showId: args.showId,
      changes: result.map((s) => ({ seatId: s.id, label: s.label, state: "held" as const })),
    }).catch(() => {});
    return { ok: true, seatIds, expiresAt: expiresAt.toISOString() };
  } catch (e) {
    if (e instanceof HoldConflict)
      return { ok: false, code: e.code, unavailable: e.labels, message: e.message };
    if (isUniqueViolation(e))
      return {
        ok: false,
        code: "SEAT_UNAVAILABLE",
        unavailable: [],
        message: "Someone just grabbed those seats.",
      };
    throw e;
  }
}

export async function releaseSeats(args: {
  showId: string;
  sessionId: string;
  seatIds?: string[];
}) {
  const released = await db
    .delete(schema.seatHolds)
    .where(
      and(
        eq(schema.seatHolds.showId, args.showId),
        eq(schema.seatHolds.sessionId, args.sessionId),
        args.seatIds?.length ? inArray(schema.seatHolds.seatId, args.seatIds) : undefined,
      ),
    )
    .returning({ seatId: schema.seatHolds.seatId });
  if (released.length) {
    const labels = await db
      .select({ id: schema.seats.id, label: schema.seats.label })
      .from(schema.seats)
      .where(
        inArray(
          schema.seats.id,
          released.map((r) => r.seatId),
        ),
      );
    publish(`show:${args.showId}`, {
      type: "seats",
      showId: args.showId,
      changes: labels.map((l) => ({ seatId: l.id, label: l.label, state: "available" as const })),
    }).catch(() => {});
  }
  return released.length;
}

export async function getSessionHolds(showId: string, sessionId: string, tx: Tx | typeof db = db) {
  return tx
    .select({
      seatId: schema.seatHolds.seatId,
      expiresAt: schema.seatHolds.expiresAt,
      label: schema.seats.label,
      category: schema.seats.category,
    })
    .from(schema.seatHolds)
    .innerJoin(schema.seats, eq(schema.seats.id, schema.seatHolds.seatId))
    .where(
      and(
        eq(schema.seatHolds.showId, showId),
        eq(schema.seatHolds.sessionId, sessionId),
        gt(schema.seatHolds.expiresAt, new Date()),
      ),
    );
}

class HoldConflict extends Error {
  constructor(
    public code: "SEAT_UNAVAILABLE" | "TOO_MANY_SEATS",
    public labels: string[],
    message: string,
  ) {
    super(message);
  }
}

export function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}
