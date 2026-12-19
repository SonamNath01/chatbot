import "server-only";
import { and, asc, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { pricesForShow } from "@/lib/booking/holds";
import { addDaysKey, fromIST, istDateKey, istMinuteOfDay } from "@/lib/time";
import type { CardCinema, CardFilm, CardShow, FilmFormat, Locale } from "@/lib/types";
import { matchScore } from "./search";
import { posterUrl } from "./urls";

export type Film = typeof schema.films.$inferSelect & { languages: string[]; formats: FilmFormat[] };
export type Cinema = typeof schema.cinemas.$inferSelect & { city: typeof schema.cities.$inferSelect; screens: (typeof schema.screens.$inferSelect)[] };

export async function listCities() {
  return db.select().from(schema.cities).orderBy(asc(schema.cities.sort));
}

export async function listCinemas(opts: { citySlug?: string; cityId?: string } = {}): Promise<Cinema[]> {
  const [cities, cinemas, screens] = await Promise.all([
    db.select().from(schema.cities),
    db.select().from(schema.cinemas).where(eq(schema.cinemas.active, true)).orderBy(asc(schema.cinemas.name)),
    db.select().from(schema.screens).where(eq(schema.screens.active, true)).orderBy(asc(schema.screens.number)),
  ]);
  const cityById = new Map(cities.map((c) => [c.id, c]));
  return cinemas
    .map((c) => ({ ...c, city: cityById.get(c.cityId)!, screens: screens.filter((s) => s.cinemaId === c.id) }))
    .filter((c) => (!opts.cityId || c.cityId === opts.cityId) && (!opts.citySlug || c.city.slug === opts.citySlug));
}

export async function getCinema(slugOrId: string) {
  const all = await listCinemas();
  return all.find((c) => c.slug === slugOrId || c.id === slugOrId || c.shortCode.toLowerCase() === slugOrId.toLowerCase()) ?? null;
}

async function attachFilmMeta(rows: (typeof schema.films.$inferSelect)[]): Promise<Film[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [langs, fmts] = await Promise.all([
    db.select().from(schema.filmLanguages).where(inArray(schema.filmLanguages.filmId, ids)),
    db.select().from(schema.filmFormats).where(inArray(schema.filmFormats.filmId, ids)),
  ]);
  return rows.map((r) => ({
    ...r,
    languages: langs.filter((l) => l.filmId === r.id).map((l) => l.language),
    formats: fmts.filter((f) => f.filmId === r.id).map((f) => f.format),
  }));
}

export async function listFilms(opts: { status?: "now_showing" | "coming_soon" } = {}) {
  const rows = await db
    .select()
    .from(schema.films)
    .where(opts.status ? eq(schema.films.status, opts.status) : sql`${schema.films.status} <> 'archived'`)
    .orderBy(asc(schema.films.releaseDate));
  return attachFilmMeta(rows);
}

export async function getFilm(slugOrId: string) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(slugOrId);
  const row = await db.query.films.findFirst({ where: isUuid ? eq(schema.films.id, slugOrId) : eq(schema.films.slug, slugOrId) });
  return row ? (await attachFilmMeta([row]))[0] : null;
}

export function filmNames(f: Pick<Film, "title" | "titleLocal" | "aliases" | "slug">) {
  return [f.title, f.slug.replace(/-/g, " "), ...Object.values(f.titleLocal ?? {}), ...(f.aliases ?? [])].filter(Boolean) as string[];
}

/** Fuzzy, multilingual film search across titles, local-script titles and aliases. */
export async function searchFilms(q: string, opts: { limit?: number; includeComingSoon?: boolean } = {}) {
  const films = await listFilms();
  return films
    .filter((f) => opts.includeComingSoon !== false || f.status === "now_showing")
    .map((f) => ({ film: f, score: Math.max(matchScore(q, filmNames(f)), matchScore(q, f.genres) * 0.6, matchScore(q, f.cast.map((c) => c.name)) * 0.7) }))
    .filter((r) => r.score >= 0.55)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 8);
}

export interface ShowtimeQuery {
  filmId?: string;
  cinemaId?: string;
  cityId?: string;
  /** IST date key yyyy-MM-dd. Defaults to today. */
  date?: string;
  /** Number of days from `date` (inclusive). */
  days?: number;
  /** IST minute-of-day window. */
  fromMinute?: number;
  toMinute?: number;
  format?: FilmFormat;
  language?: string;
  includePast?: boolean;
}

export interface Showtime {
  id: string;
  filmId: string;
  cinemaId: string;
  screenId: string;
  screenName: string;
  screenNumber: number;
  startsAt: Date;
  endsAt: Date;
  dateKey: string;
  format: FilmFormat;
  language: string;
  capacity: number;
  taken: number;
  occupancy: number;
  soldOut: boolean;
  fastFilling: boolean;
  minPricePaise: number;
}

export async function getShowtimes(q: ShowtimeQuery): Promise<Showtime[]> {
  const date = q.date ?? istDateKey();
  const start = fromIST(date, "00:00");
  const end = fromIST(addDaysKey(date, q.days ?? 1), "00:00");
  const now = new Date(Date.now() - 10 * 60_000);
  const conds = [
    gte(schema.shows.startsAt, start),
    lt(schema.shows.startsAt, end),
    eq(schema.shows.status, "scheduled"),
    q.includePast ? undefined : gt(schema.shows.startsAt, now),
    q.filmId ? eq(schema.shows.filmId, q.filmId) : undefined,
    q.cinemaId ? eq(schema.shows.cinemaId, q.cinemaId) : undefined,
    q.format ? eq(schema.shows.format, q.format) : undefined,
    q.language ? sql`lower(${schema.shows.language}) = ${q.language.toLowerCase()}` : undefined,
    q.cityId ? inArray(schema.shows.cinemaId, db.select({ id: schema.cinemas.id }).from(schema.cinemas).where(eq(schema.cinemas.cityId, q.cityId))) : undefined,
  ];
  const rows = await db
    .select({
      show: schema.shows,
      screenName: schema.screens.name,
      screenNumber: schema.screens.number,
      capacity: schema.screens.capacity,
      booked: sql<number>`(select count(*)::int from ${schema.bookingSeats} bs where bs.show_id = ${schema.shows.id} and bs.released_at is null)`,
      held: sql<number>`(select count(*)::int from ${schema.seatHolds} h where h.show_id = ${schema.shows.id} and h.expires_at > now())`,
    })
    .from(schema.shows)
    .innerJoin(schema.screens, eq(schema.screens.id, schema.shows.screenId))
    .where(and(...conds))
    .orderBy(asc(schema.shows.startsAt));

  const filtered = rows.filter((r) => {
    if (q.fromMinute == null && q.toMinute == null) return true;
    const m = istMinuteOfDay(r.show.startsAt);
    return (q.fromMinute == null || m >= q.fromMinute) && (q.toMinute == null || m < q.toMinute);
  });

  const priceCache = new Map<string, number>();
  const out: Showtime[] = [];
  for (const r of filtered) {
    const key = `${r.show.cinemaId}|${r.show.format}|${istDateKey(r.show.startsAt)}|${Math.floor(istMinuteOfDay(r.show.startsAt) / 60)}`;
    if (!priceCache.has(key)) {
      const p = await pricesForShow(r.show);
      priceCache.set(key, Math.min(...Object.values(p).filter((v) => v > 0)));
    }
    const taken = r.booked + r.held;
    const occupancy = r.capacity ? taken / r.capacity : 0;
    out.push({
      id: r.show.id,
      filmId: r.show.filmId,
      cinemaId: r.show.cinemaId,
      screenId: r.show.screenId,
      screenName: r.screenName,
      screenNumber: r.screenNumber,
      startsAt: r.show.startsAt,
      endsAt: r.show.endsAt,
      dateKey: istDateKey(r.show.startsAt),
      format: r.show.format,
      language: r.show.language,
      capacity: r.capacity,
      taken,
      occupancy: Math.min(1, Math.round(occupancy * 1000) / 1000),
      soldOut: taken >= r.capacity,
      fastFilling: occupancy >= 0.8 && taken < r.capacity,
      minPricePaise: priceCache.get(key)!,
    });
  }
  return out;
}

export async function getShow(showId: string) {
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show) return null;
  const [film, cinema, screen] = await Promise.all([getFilm(show.filmId), getCinema(show.cinemaId), db.query.screens.findFirst({ where: eq(schema.screens.id, show.screenId) })]);
  if (!film || !cinema || !screen) return null;
  const [st] = await getShowtimes({ filmId: film.id, cinemaId: cinema.id, date: istDateKey(show.startsAt), includePast: true }).then((all) => all.filter((s) => s.id === show.id));
  return { show, film, cinema, screen, showtime: st ?? null };
}

export async function listFnb() {
  return db.select().from(schema.fnbItems).where(eq(schema.fnbItems.active, true)).orderBy(asc(schema.fnbItems.sort));
}

export async function listActiveOffers() {
  const now = new Date();
  return db
    .select()
    .from(schema.offers)
    .where(and(eq(schema.offers.active, true), lt(schema.offers.validFrom, now), gt(schema.offers.validTo, now)))
    .orderBy(asc(schema.offers.kind));
}

export async function listFaqs() {
  return db.select().from(schema.faqs).where(eq(schema.faqs.active, true)).orderBy(asc(schema.faqs.sort));
}

/* ---------- Card mappers (chat + WhatsApp) ---------- */

export const toCardFilm = (f: Film): CardFilm => ({
  id: f.id,
  slug: f.slug,
  title: f.title,
  posterUrl: posterUrl(f),
  certificate: f.certificate,
  runtimeMin: f.runtimeMin,
  languages: f.languages,
  genres: f.genres,
});

export const toCardCinema = (c: Cinema, locale: Locale = "en"): CardCinema => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  city: c.city.name[locale] ?? c.city.name.en,
  address: c.address,
  lat: Number(c.lat),
  lng: Number(c.lng),
});

export const toCardShow = (s: Showtime, cinemaName: string): CardShow => ({
  id: s.id,
  startsAt: s.startsAt.toISOString(),
  format: s.format,
  language: s.language,
  screenName: s.screenName,
  cinemaName,
  occupancy: s.occupancy,
  minPricePaise: s.minPricePaise,
  soldOut: s.soldOut,
});

