"use server";
import { and, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { after as after_ } from "next/server";
import { z } from "zod";
import { alertShowChange } from "@/lib/notify/account";
import { db, schema } from "@/db";
import { ActionError, assertCinemaScope, catalogChanged, runAction } from "@/lib/admin/guard";
import {
  expandBulk,
  findClashes,
  overlaps,
  parseTimes,
  showEndsAt,
  TURNAROUND_MIN,
} from "@/lib/admin/schedule";
import { cancelBooking } from "@/lib/booking/refunds";
import { audit, type StaffContext } from "@/lib/staff";
import { addDaysKey, fromIST, fmtIST } from "@/lib/time";
import type { FilmFormat } from "@/lib/types";

const FORMATS = ["2d", "3d", "vistara", "rumble", "laser"] as const;
const DateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

async function loadFilm(filmId: string) {
  const film = await db.query.films.findFirst({ where: eq(schema.films.id, filmId) });
  if (!film) throw new ActionError("That film is gone.");
  if (film.status === "archived")
    throw new ActionError("That film is archived. Bring it back on the Films screen first.");
  const [langs, formats] = await Promise.all([
    db.select().from(schema.filmLanguages).where(eq(schema.filmLanguages.filmId, filmId)),
    db.select().from(schema.filmFormats).where(eq(schema.filmFormats.filmId, filmId)),
  ]);
  return { film, languages: langs.map((l) => l.language), formats: formats.map((f) => f.format) };
}

async function loadScreens(staff: StaffContext, ids: string[]) {
  const screens = await db.select().from(schema.screens).where(inArray(schema.screens.id, ids));
  if (screens.length !== ids.length) throw new ActionError("One of those screens is gone.");
  for (const s of screens) {
    assertCinemaScope(staff, s.cinemaId);
    if (!s.active) throw new ActionError(`${s.name} is switched off.`);
  }
  return screens;
}

function checkPlayable(
  film: Awaited<ReturnType<typeof loadFilm>>,
  screens: { name: string; formats: FilmFormat[] }[],
  language: string,
  format: FilmFormat,
) {
  if (!film.languages.includes(language))
    throw new ActionError(`${film.film.title} isn't available in ${language}.`, {
      language: "Not a language this film has.",
    });
  if (film.formats.length && !film.formats.includes(format))
    throw new ActionError(`${film.film.title} doesn't come in ${format.toUpperCase()}.`, {
      format: "Not a format this film has.",
    });
  const bad = screens.find((s) => !s.formats.includes(format));
  if (bad)
    throw new ActionError(`${bad.name} can't project ${format.toUpperCase()}.`, {
      format: `${bad.name} can't play this.`,
    });
}

async function existingOn(screenIds: string[], from: Date, to: Date, exceptId?: string) {
  return db
    .select({
      id: schema.shows.id,
      screenId: schema.shows.screenId,
      startsAt: schema.shows.startsAt,
      endsAt: schema.shows.endsAt,
      title: schema.films.title,
    })
    .from(schema.shows)
    .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
    .where(
      and(
        inArray(schema.shows.screenId, screenIds),
        eq(schema.shows.status, "scheduled"),
        lt(schema.shows.startsAt, new Date(to.getTime() + TURNAROUND_MIN * 60_000)),
        gte(schema.shows.endsAt, new Date(from.getTime() - TURNAROUND_MIN * 60_000)),
        exceptId ? ne(schema.shows.id, exceptId) : undefined,
      ),
    );
}

const clashText = (c: { title: string; startsAt: Date; endsAt: Date }) =>
  `${c.title} ${fmtIST(c.startsAt, "HH:mm")}–${fmtIST(c.endsAt, "HH:mm")}`;

/* ---------- Single show ---------- */

const ShowInput = z.object({
  filmId: z.uuid("Pick a film."),
  screenId: z.uuid("Pick a screen."),
  date: DateKey,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, like 21:30."),
  language: z.string().min(1, "Pick a language."),
  format: z.enum(FORMATS),
});

export async function createShow(input: z.input<typeof ShowInput>) {
  return runAction("shows.write", async (staff) => {
    const v = ShowInput.parse(input);
    const film = await loadFilm(v.filmId);
    const [screen] = await loadScreens(staff, [v.screenId]);
    checkPlayable(film, [screen], v.language, v.format);
    const startsAt = fromIST(v.date, v.time);
    if (startsAt.getTime() < Date.now())
      throw new ActionError("That time has already passed.", { time: "In the past." });
    const endsAt = showEndsAt(startsAt, film.film.runtimeMin);
    const clash = (await existingOn([screen.id], startsAt, endsAt)).find((e) =>
      overlaps({ screenId: screen.id, startsAt, endsAt }, e),
    );
    if (clash)
      throw new ActionError(
        `Clashes with ${clashText(clash)} on ${screen.name}, including ${TURNAROUND_MIN} minutes to clean.`,
        { time: "Clashes." },
      );
    const [show] = await db
      .insert(schema.shows)
      .values({
        filmId: v.filmId,
        screenId: screen.id,
        cinemaId: screen.cinemaId,
        startsAt,
        endsAt,
        language: v.language,
        format: v.format,
      })
      .returning();
    await audit(staff, "show.create", "show", show.id, null, show);
    catalogChanged();
    return { id: show.id };
  });
}

const UpdateInput = ShowInput.extend({ id: z.uuid() });

export async function updateShow(input: z.input<typeof UpdateInput>) {
  return runAction("shows.write", async (staff) => {
    const v = UpdateInput.parse(input);
    const before = await db.query.shows.findFirst({ where: eq(schema.shows.id, v.id) });
    if (!before) throw new ActionError("That show is gone.");
    assertCinemaScope(staff, before.cinemaId);
    if (before.status !== "scheduled")
      throw new ActionError("This show was cancelled and can't be edited.");
    const film = await loadFilm(v.filmId);
    const [screen] = await loadScreens(staff, [v.screenId]);
    checkPlayable(film, [screen], v.language, v.format);
    const startsAt = fromIST(v.date, v.time);
    const endsAt = showEndsAt(startsAt, film.film.runtimeMin);
    const [{ sold }] = (await db.execute(
      sql`select count(*)::int as sold from booking_seats where show_id = ${v.id} and released_at is null`,
    )) as unknown as { sold: number }[];
    const moved =
      before.screenId !== screen.id ||
      before.startsAt.getTime() !== startsAt.getTime() ||
      before.filmId !== v.filmId ||
      before.format !== v.format ||
      before.language !== v.language;
    if (sold > 0 && moved)
      throw new ActionError(
        `${sold} seats are already sold. Cancel the show (which refunds everyone) and schedule a new one instead.`,
      );
    const clash = (await existingOn([screen.id], startsAt, endsAt, v.id)).find((e) =>
      overlaps({ screenId: screen.id, startsAt, endsAt }, e),
    );
    if (clash)
      throw new ActionError(`Clashes with ${clashText(clash)} on ${screen.name}.`, {
        time: "Clashes.",
      });
    const after = {
      filmId: v.filmId,
      screenId: screen.id,
      cinemaId: screen.cinemaId,
      startsAt,
      endsAt,
      language: v.language,
      format: v.format,
    };
    await db.update(schema.shows).set(after).where(eq(schema.shows.id, v.id));
    await audit(staff, "show.update", "show", v.id, before, after);
    catalogChanged();
    after_(() => alertShowChange(v.id));
  });
}

const CancelInput = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(3, "Say why, for the refund note.").max(200),
});

/** Cancels a show and refunds every paid booking in full. */
export async function cancelShow(input: z.input<typeof CancelInput>) {
  return runAction("shows.write", async (staff) => {
    const v = CancelInput.parse(input);
    const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, v.id) });
    if (!show) throw new ActionError("That show is gone.");
    assertCinemaScope(staff, show.cinemaId);
    if (show.status !== "scheduled") throw new ActionError("Already cancelled.");
    const paid = await db
      .select()
      .from(schema.bookings)
      .where(
        and(
          eq(schema.bookings.showId, show.id),
          inArray(schema.bookings.status, ["paid", "checked_in"]),
        ),
      );
    if (paid.length && !(staff.role === "super_admin" || staff.role === "manager"))
      throw new ActionError("Only a manager can cancel a show with sold tickets.");
    await db.update(schema.shows).set({ status: "cancelled" }).where(eq(schema.shows.id, show.id));
    await db.delete(schema.seatHolds).where(eq(schema.seatHolds.showId, show.id));
    let refunded = 0;
    for (const b of paid) {
      await cancelBooking({
        bookingId: b.id,
        initiatedBy: `staff:${staff.userId}`,
        reason: `Show cancelled: ${v.reason}`,
        override: { refundPaise: b.totalPaise },
      });
      refunded += b.totalPaise;
    }
    await db
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(and(eq(schema.bookings.showId, show.id), eq(schema.bookings.status, "pending")));
    await audit(
      staff,
      "show.cancel",
      "show",
      show.id,
      { status: show.status },
      {
        status: "cancelled",
        reason: v.reason,
        bookingsRefunded: paid.length,
        refundedPaise: refunded,
      },
    );
    catalogChanged();
    after_(() => alertShowChange(show.id));
    return { bookings: paid.length, refundedPaise: refunded };
  });
}

/* ---------- Bulk ---------- */

const BulkInput = z.object({
  filmId: z.uuid("Pick a film."),
  screenIds: z.array(z.uuid()).min(1, "Tick at least one screen.").max(50),
  from: DateKey,
  to: DateKey,
  days: z.array(z.number().int().min(0).max(6)),
  times: z.string().min(1, "Add at least one start time.").max(500, "That's too many start times."),
  language: z.string().min(1, "Pick a language."),
  format: z.enum(FORMATS),
});

export interface BulkPreviewRow {
  screenId: string;
  screenName: string;
  businessDay: string;
  time: string;
  startsAt: string;
  endsAt: string;
  clash: string | null;
}

async function planBulk(staff: StaffContext, input: z.input<typeof BulkInput>) {
  const v = BulkInput.parse(input);
  if (v.from > v.to)
    throw new ActionError("The end date is before the start date.", { to: "Before the start." });
  if (v.to > addDaysKey(v.from, 62))
    throw new ActionError("Schedule at most two months at a time.", { to: "Too far." });
  const { times, invalid } = parseTimes(v.times);
  if (invalid.length)
    throw new ActionError(
      `Couldn't read ${invalid.map((i) => `"${i}"`).join(", ")}. Use times like 10:00, 13:30, 9pm.`,
      { times: "Check the times." },
    );
  if (!times.length) throw new ActionError("Add at least one start time.", { times: "Required." });
  const film = await loadFilm(v.filmId);
  const screens = await loadScreens(staff, v.screenIds);
  checkPlayable(film, screens, v.language, v.format);
  const slots = expandBulk({
    fromKey: v.from,
    toKey: v.to,
    days: v.days,
    times,
    screenIds: v.screenIds,
    runtimeMin: film.film.runtimeMin,
    max: 600,
  });
  if (slots.length > 600)
    throw new ActionError("That's over 600 shows. Keep it under 600 per batch.");
  const now = Date.now();
  const upcoming = slots.filter((s) => s.startsAt.getTime() > now);
  const existing = upcoming.length
    ? await existingOn(
        v.screenIds,
        upcoming[0].startsAt,
        new Date(Math.max(...upcoming.map((s) => s.endsAt.getTime()))),
      )
    : [];
  const res = findClashes(upcoming, existing);
  const name = new Map(screens.map((s) => [s.id, s.name]));
  const rows: BulkPreviewRow[] = res.map(({ slot, with: w }) => ({
    screenId: slot.screenId,
    screenName: name.get(slot.screenId) ?? "",
    businessDay: slot.businessDay,
    time: slot.time,
    startsAt: slot.startsAt.toISOString(),
    endsAt: slot.endsAt.toISOString(),
    clash: w.length
      ? "title" in w[0]
        ? clashText(w[0] as { title: string; startsAt: Date; endsAt: Date })
        : "Another new show in this batch"
      : null,
  }));
  return { v, film, screens, rows, past: slots.length - upcoming.length };
}

export async function previewBulk(input: z.input<typeof BulkInput>) {
  return runAction("shows.write", async (staff) => {
    const { rows, past, film } = await planBulk(staff, input);
    return { rows, past, runtimeMin: film.film.runtimeMin };
  });
}

export async function createBulk(input: z.input<typeof BulkInput>) {
  return runAction("shows.write", async (staff) => {
    const { v, screens, rows } = await planBulk(staff, input);
    const ok = rows.filter((r) => !r.clash);
    if (!ok.length) throw new ActionError("Every one of those slots clashes. Nothing was created.");
    const cinema = new Map(screens.map((s) => [s.id, s.cinemaId]));
    const created = await db
      .insert(schema.shows)
      .values(
        ok.map((r) => ({
          filmId: v.filmId,
          screenId: r.screenId,
          cinemaId: cinema.get(r.screenId)!,
          startsAt: new Date(r.startsAt),
          endsAt: new Date(r.endsAt),
          language: v.language,
          format: v.format,
        })),
      )
      .returning({ id: schema.shows.id });
    await audit(staff, "show.bulk_create", "show", null, null, {
      filmId: v.filmId,
      screenIds: v.screenIds,
      from: v.from,
      to: v.to,
      days: v.days,
      times: v.times,
      language: v.language,
      format: v.format,
      created: created.length,
      skipped: rows.length - ok.length,
    });
    catalogChanged();
    return { created: created.length, skipped: rows.length - ok.length };
  });
}

/** A show nobody has booked can be removed outright; otherwise it must be cancelled. */
export async function deleteShow(input: { id: string }) {
  return runAction("shows.write", async (staff) => {
    const id = z.uuid().parse(input.id);
    const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, id) });
    if (!show) throw new ActionError("That show is gone.");
    assertCinemaScope(staff, show.cinemaId);
    const [b] = await db
      .select({ id: schema.bookings.id })
      .from(schema.bookings)
      .where(eq(schema.bookings.showId, id))
      .limit(1);
    const [s] = await db
      .select({ id: schema.bookingSeats.id })
      .from(schema.bookingSeats)
      .where(and(eq(schema.bookingSeats.showId, id), isNull(schema.bookingSeats.releasedAt)))
      .limit(1);
    if (b || s)
      throw new ActionError("This show has bookings. Cancel it instead so customers are refunded.");
    await db.delete(schema.shows).where(eq(schema.shows.id, id));
    await audit(staff, "show.delete", "show", id, show, null);
    catalogChanged();
  });
}
