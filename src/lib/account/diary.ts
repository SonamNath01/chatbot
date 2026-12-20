import "server-only";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { backdropUrl, posterUrl } from "@/lib/catalog/urls";
import { addDaysKey, fromIST, istDateKey } from "@/lib/time";

export const monthKey = (d = new Date()) => istDateKey(d).slice(0, 7);
export const prevMonthKey = (key: string) => addDaysKey(`${key}-01`, -1).slice(0, 7);
const nextMonthStart = (key: string) => fromIST(`${addDaysKey(`${key}-28`, 5).slice(0, 7)}-01`);

/** The films a number watched in one IST month, oldest first. */
export async function diaryFor(phone: string, key = monthKey()) {
  const rows = await db
    .select({
      bookingId: schema.bookings.id,
      seats: schema.bookings.seatCount,
      startsAt: schema.shows.startsAt,
      cinema: schema.cinemas.name,
      film: schema.films,
    })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
    .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
    .where(
      and(
        eq(schema.bookings.contactPhone, phone),
        inArray(schema.bookings.status, ["paid", "checked_in"]),
        gte(schema.shows.startsAt, fromIST(`${key}-01`)),
        lt(schema.shows.startsAt, nextMonthStart(key)),
        lt(schema.shows.startsAt, new Date()),
      ),
    )
    .orderBy(asc(schema.shows.startsAt));
  const entries = rows.map((r) => ({
    bookingId: r.bookingId,
    startsAt: r.startsAt.toISOString(),
    cinema: r.cinema,
    seats: r.seats,
    film: {
      title: r.film.title,
      slug: r.film.slug,
      runtimeMin: r.film.runtimeMin,
      genres: r.film.genres,
      posterUrl: posterUrl(r.film),
      backdropUrl: backdropUrl(r.film),
    },
  }));
  const count = (xs: string[]) =>
    Object.entries(
      xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {}),
    ).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    month: key,
    entries,
    minutes: entries.reduce((s, e) => s + e.film.runtimeMin, 0),
    topCinema: count(entries.map((e) => e.cinema)),
    topGenre: count(entries.flatMap((e) => e.film.genres)),
  };
}

/** E-tickets this calendar year: every seat is a paper ticket not printed. */
export async function paperlessThisYear(phone: string, now = new Date()) {
  const [r] = await db
    .select({ n: sql<number>`coalesce(sum(${schema.bookings.seatCount}), 0)::int` })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.contactPhone, phone),
        inArray(schema.bookings.status, ["paid", "checked_in"]),
        inArray(schema.bookings.channel, ["web", "whatsapp"]),
        gte(schema.bookings.createdAt, fromIST(`${istDateKey(now).slice(0, 4)}-01-01`)),
      ),
    );
  return r?.n ?? 0;
}
