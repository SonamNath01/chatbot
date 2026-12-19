import "server-only";
import { and, asc, eq, gt, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { posterUrl } from "@/lib/catalog/urls";
import { applyDeal, dealFor, type Deal } from "./pricing";
import { pricesForShow } from "./holds";
import { getBookingSettings } from "./settings";

export interface ShowCard {
  showId: string;
  filmTitle: string;
  poster: string;
  cinema: string;
  screen: string;
  startsAt: string;
  kind: string | null;
  host: string | null;
  seatsLeft: number;
  fromPaise: number;
  percent: number;
}

const base = () =>
  db
    .select({
      show: schema.shows,
      film: schema.films,
      cinema: schema.cinemas.name,
      screen: schema.screens.name,
      kind: schema.showEvents.kind,
      host: schema.showEvents.host,
      taken: sql<number>`(select count(*)::int from booking_seats bs where bs.show_id = ${schema.shows.id} and bs.released_at is null)
        + (select count(*)::int from seat_holds h where h.show_id = ${schema.shows.id} and h.expires_at > now())`,
      total: sql<number>`(select count(*)::int from seats s where s.screen_id = ${schema.shows.screenId} and s.active)`,
    })
    .from(schema.shows)
    .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
    .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
    .innerJoin(schema.screens, eq(schema.screens.id, schema.shows.screenId))
    .leftJoin(schema.showEvents, eq(schema.showEvents.showId, schema.shows.id));

async function toCard(
  r: Awaited<ReturnType<typeof base>>[number],
  deal: Deal | null,
): Promise<ShowCard> {
  const prices = await pricesForShow(r.show);
  const min = Math.min(
    ...Object.values(prices).filter((p): p is number => typeof p === "number" && p > 0),
  );
  return {
    showId: r.show.id,
    filmTitle: r.film.title,
    poster: posterUrl(r.film),
    cinema: r.cinema,
    screen: r.screen,
    startsAt: r.show.startsAt.toISOString(),
    kind: r.kind,
    host: r.host,
    seatsLeft: Math.max(0, r.total - r.taken),
    fromPaise: Number.isFinite(min) ? (deal ? applyDeal(min, deal) : min) : 0,
    percent: deal?.percent ?? 0,
  };
}

/** Upcoming cricket, concert, comedy and gaming shows. */
export async function listEventShows(): Promise<ShowCard[]> {
  const rows = await base()
    .where(
      and(
        eq(schema.shows.status, "scheduled"),
        gt(schema.shows.startsAt, new Date()),
        sql`${schema.showEvents.showId} is not null`,
      ),
    )
    .orderBy(asc(schema.shows.startsAt))
    .limit(40);
  return Promise.all(rows.map((r) => toCard(r, null)));
}

/** Shows starting soon with seats to spare, at the last-minute deal price. */
export async function listLastMinuteDeals(
  now = new Date(),
): Promise<{ cards: ShowCard[]; hours: number; percent: number }> {
  const s = await getBookingSettings();
  const hours = Math.round(s.lastMinute.minutesBefore / 60);
  if (!s.lastMinute.enabled) return { cards: [], hours, percent: s.lastMinute.percent };
  const rows = await base()
    .where(
      and(
        eq(schema.shows.status, "scheduled"),
        gt(schema.shows.startsAt, now),
        lt(schema.shows.startsAt, new Date(now.getTime() + s.lastMinute.minutesBefore * 60_000)),
      ),
    )
    .orderBy(asc(schema.shows.startsAt))
    .limit(40);
  const cards = [];
  for (const r of rows) {
    const deal = dealFor(s, {
      startsAt: r.show.startsAt,
      now,
      occupancy: r.total ? r.taken / r.total : 0,
    });
    if (deal?.kind === "last_minute" && r.total > r.taken) cards.push(await toCard(r, deal));
  }
  return { cards, hours, percent: s.lastMinute.percent };
}
