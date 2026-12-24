import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  getCinema,
  getFilm,
  getShowtimes,
  listActiveOffers,
  listCinemas,
  listCities,
  listFaqs,
  listFilms,
} from "@/lib/catalog";
import { dayPart } from "@/lib/catalog/site-rules";
import { sortOffers } from "@/lib/settings";
import { istDateKey, istMinuteOfDay } from "@/lib/time";

export async function cities() {
  "use cache";
  cacheLife("hours");
  cacheTag("cities");
  return listCities();
}

export async function cinemas() {
  "use cache";
  cacheLife("hours");
  cacheTag("cinemas");
  return (await listCinemas()).sort((a, b) => a.city.sort - b.city.sort);
}

export async function cinema(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("cinemas");
  return getCinema(slug);
}

export async function films() {
  "use cache";
  cacheLife("minutes");
  cacheTag("films");
  return listFilms();
}

/** Films still to open, soonest first. */
export async function comingSoon() {
  "use cache";
  cacheLife("minutes");
  cacheTag("films");
  const today = istDateKey();
  return (await listFilms())
    .filter((f) => f.status === "coming_soon" && String(f.releaseDate) > today)
    .sort((a, b) => String(a.releaseDate).localeCompare(String(b.releaseDate)));
}

export async function film(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("films");
  return getFilm(slug);
}

export async function offers() {
  "use cache";
  cacheLife("minutes");
  cacheTag("offers");
  return sortOffers(await listActiveOffers());
}

export async function faqs() {
  "use cache";
  cacheLife("hours");
  cacheTag("faqs");
  return listFaqs();
}

export interface FilmIndex {
  dates: string[];
  cinemas: string[];
  formats: string[];
  minPrice: Record<string, number>;
  subtitled: boolean;
  loop: boolean;
  /** `${dateKey}|${dayPart}` for every show. */
  parts: string[];
}

/** Per-film summary of the next 7 days of shows, for the films page filters. */
export async function filmIndex(today: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("shows");
  const [shows, langs, cins] = await Promise.all([
    getShowtimes({ date: today, days: 7 }),
    db.select().from(schema.filmLanguages),
    listCinemas(),
  ]);
  const loopCinemas = new Set(
    cins.filter((c) => c.accessibility.some((a) => /hearing loop/i.test(a))).map((c) => c.id),
  );
  const out: Record<string, FilmIndex> = {};
  for (const l of langs) {
    out[l.filmId] ??= {
      dates: [],
      cinemas: [],
      formats: [],
      minPrice: {},
      subtitled: false,
      loop: false,
      parts: [],
    };
    if (l.subtitles) out[l.filmId].subtitled = true;
  }
  for (const s of shows) {
    const f = (out[s.filmId] ??= {
      dates: [],
      cinemas: [],
      formats: [],
      minPrice: {},
      subtitled: false,
      loop: false,
      parts: [],
    });
    const part = `${s.dateKey}|${dayPart(istMinuteOfDay(s.startsAt))}`;
    if (!f.parts.includes(part)) f.parts.push(part);
    if (!f.dates.includes(s.dateKey)) f.dates.push(s.dateKey);
    if (!f.cinemas.includes(s.cinemaId)) f.cinemas.push(s.cinemaId);
    if (!f.formats.includes(s.format)) f.formats.push(s.format);
    if (!s.soldOut)
      f.minPrice[s.dateKey] = Math.min(f.minPrice[s.dateKey] ?? Infinity, s.minPricePaise);
    if (loopCinemas.has(s.cinemaId)) f.loop = true;
  }
  return out;
}

export async function filmLanguages(filmId: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("films");
  return db.select().from(schema.filmLanguages).where(eq(schema.filmLanguages.filmId, filmId));
}

export const directionsUrl = (lat: string | number, lng: string | number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
