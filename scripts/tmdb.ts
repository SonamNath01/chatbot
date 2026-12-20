import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { addDaysKey, istDateKey } from "../src/lib/time";
import type { Certificate, FilmFormat, FilmPalette } from "../src/lib/types";
import type { SnapshotFilm } from "./seed-types";

const KEY = process.env.TMDB_API_KEY?.trim();
if (!KEY) throw new Error("TMDB_API_KEY is not set. See README → Real film data.");
const BEARER = KEY.length > 40;
const API = process.env.TMDB_API_BASE?.replace(/\/$/, "") || "https://api.tmdb.org/3";
const IMG = "https://image.tmdb.org/t/p";
const OUT = path.join(process.cwd(), "scripts/films.snapshot.json");
const NOW_SHOWING = 16;
const COMING_SOON = 6;
const TODAY = istDateKey();

const LANGUAGES: Record<string, string> = {
  hi: "Hindi",
  gu: "Gujarati",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  kn: "Kannada",
  mr: "Marathi",
  pa: "Punjabi",
  bn: "Bengali",
  en: "English",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  fr: "French",
  es: "Spanish",
};
const SOUTH = ["ta", "te", "ml", "kn"];
/** Classics brought back for a re-release run: some playing now, some returning soon. */
const CLASSICS: [string, number][] = [
  ["Sholay", 1975],
  ["Dilwale Dulhania Le Jayenge", 1995],
  ["Chhello Divas", 2015],
  ["Lagaan", 2001],
  ["Interstellar", 2014],
  ["3 Idiots", 2009],
];
const DISCOVER = ["hi", "gu", "ta", "te", "ml", "kn", "en"];

interface ListItem {
  id: number;
  popularity: number;
}
interface Details {
  id: number;
  title: string;
  original_title: string;
  original_language: string;
  overview: string;
  tagline: string;
  runtime: number | null;
  release_date: string;
  popularity: number;
  vote_average: number;
  vote_count: number;
  budget: number;
  poster_path: string | null;
  backdrop_path: string | null;
  genres: { name: string }[];
  credits: {
    cast: { name: string; character: string; order: number }[];
    crew: { name: string; job: string; department: string }[];
  };
  videos: {
    results: {
      key: string;
      site: string;
      type: string;
      official: boolean;
      iso_639_1: string;
      published_at: string;
    }[];
  };
  release_dates: {
    results: {
      iso_3166_1: string;
      release_dates: { certification: string; type: number; release_date: string }[];
    }[];
  };
  images: {
    backdrops: {
      file_path: string;
      iso_639_1: string | null;
      vote_average: number;
      width: number;
    }[];
  };
  translations: {
    translations: {
      iso_639_1: string;
      data: { title?: string; overview?: string; tagline?: string };
    }[];
  };
  alternative_titles: { titles: { iso_3166_1: string; title: string }[] };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tmdb<T>(route: string, params: Record<string, string | number> = {}): Promise<T> {
  const url = new URL(API + route);
  for (const [k, v] of Object.entries({ language: "en-US", ...params }))
    url.searchParams.set(k, String(v));
  if (!BEARER) url.searchParams.set("api_key", KEY!);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: BEARER
        ? { Authorization: `Bearer ${KEY}`, accept: "application/json" }
        : { accept: "application/json" },
    });
    if (res.ok) return res.json() as Promise<T>;
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep(800 * (attempt + 1));
      continue;
    }
    throw new Error(`TMDB ${route} failed with ${res.status}`);
  }
}

async function pages(route: string, params: Record<string, string | number>, count: number) {
  const all = await Promise.all(
    Array.from({ length: count }, (_, i) =>
      tmdb<{ results: ListItem[]; total_pages: number }>(route, { ...params, page: i + 1 }),
    ),
  );
  return all.flatMap((p) => p.results);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>) {
  const out: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const DEVANAGARI = /[\u0900-\u097F]/;
const GUJARATI = /[\u0A80-\u0AFF]/;
const TAMIL = /[\u0B80-\u0BFF]/;
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{S}]+$/u;

function indiaRelease(d: Details) {
  const dates = d.release_dates.results.find((r) => r.iso_3166_1 === "IN")?.release_dates ?? [];
  const theatrical = dates
    .filter((r) => r.type === 3 || r.type === 2)
    .sort((a, b) => a.release_date.localeCompare(b.release_date));
  const pick =
    theatrical.find((r) => r.release_date.slice(0, 10) >= addDaysKey(TODAY, -120)) ??
    theatrical.at(-1);
  return {
    date: pick?.release_date.slice(0, 10) ?? d.release_date,
    cert: dates.map((r) => r.certification).find(Boolean) ?? "",
  };
}

function certificate(d: Details, inCert: string): Certificate {
  const c = inCert.toUpperCase().replace(/[\s/]/g, "");
  if (c === "U") return "U";
  if (c === "UA7+") return "UA7+";
  if (c === "UA13+" || c === "UA") return "UA13+";
  if (c === "UA16+") return "UA16+";
  if (c === "A" || c === "S") return "A";
  const us = d.release_dates.results
    .find((r) => r.iso_3166_1 === "US")
    ?.release_dates.map((r) => r.certification)
    .find(Boolean);
  const fromUs: Record<string, Certificate> = {
    G: "U",
    PG: "UA7+",
    "PG-13": "UA13+",
    R: "UA16+",
    "NC-17": "A",
  };
  if (us && fromUs[us]) return fromUs[us];
  const g = d.genres.map((x) => x.name);
  if (g.includes("Horror")) return "UA16+";
  if (g.includes("Animation") || g.includes("Family")) return "U";
  return "UA13+";
}

function trailer(d: Details) {
  const yt = d.videos.results.filter(
    (v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"),
  );
  const rank = (v: (typeof yt)[number]) =>
    (v.type === "Trailer" ? 8 : 0) +
    (v.official ? 4 : 0) +
    (v.iso_639_1 === d.original_language ? 2 : v.iso_639_1 === "en" ? 1 : 0);
  const best = yt.sort(
    (a, b) => rank(b) - rank(a) || b.published_at.localeCompare(a.published_at),
  )[0];
  return best ? `https://www.youtube.com/watch?v=${best.key}` : null;
}

function translation(d: Details, lang: string) {
  return d.translations.translations.find((t) => t.iso_639_1 === lang)?.data ?? {};
}

function aliases(d: Details) {
  const names = [
    d.original_title,
    ...d.alternative_titles.titles
      .filter((t) => ["IN", "US", "GB"].includes(t.iso_3166_1))
      .map((t) => t.title),
    d.title.split(/[:–-]/)[0],
  ];
  const seen = new Set([d.title.toLowerCase()]);
  return names
    .map((n) => n.trim())
    .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
    .slice(0, 8);
}

function crew(d: Details) {
  const jobs: [string, string[]][] = [
    ["Director", ["Director"]],
    ["Writer", ["Screenplay", "Writer", "Story"]],
    ["Music", ["Original Music Composer", "Music", "Music Director"]],
    ["Cinematography", ["Director of Photography", "Cinematography"]],
  ];
  return jobs.flatMap(([job, matches]) => {
    const names = [
      ...new Set(d.credits.crew.filter((c) => matches.includes(c.job)).map((c) => c.name)),
    ].slice(0, 2);
    return names.map((name) => ({ name, job }));
  });
}

function languages(orig: string) {
  const name = LANGUAGES[orig] ?? "English";
  if (orig === "hi") return [{ language: "Hindi", subtitles: "English" }];
  if (orig === "gu") return [{ language: "Gujarati", subtitles: "English" }];
  if (orig === "en") return [{ language: "English" }, { language: "Hindi", dubbed: true }];
  if (SOUTH.includes(orig) || ["mr", "pa", "bn"].includes(orig))
    return [
      { language: name, subtitles: "English" },
      { language: "Hindi", dubbed: true },
    ];
  return [
    { language: name, subtitles: "English" },
    { language: "English", dubbed: true },
    { language: "Hindi", dubbed: true },
  ];
}

function formats(d: Details, big: boolean): FilmFormat[] {
  const g = d.genres.map((x) => x.name);
  const spectacle = g.some((x) =>
    ["Action", "Adventure", "Science Fiction", "Fantasy", "Animation"].includes(x),
  );
  const out: FilmFormat[] = ["2d"];
  if (big) out.push("vistara");
  if (big && g.some((x) => ["Action", "Adventure", "Science Fiction", "Horror"].includes(x)))
    out.push("rumble");
  out.push("laser");
  if (spectacle && (d.original_language === "en" || big)) out.push("3d");
  return out;
}

const MOTIFS: [string, FilmPalette["motif"]][] = [
  ["Science Fiction", "orbit"],
  ["Romance", "window"],
  ["Horror", "figure"],
  ["Thriller", "horizon"],
  ["Mystery", "horizon"],
  ["Action", "stripes"],
  ["Animation", "circle"],
  ["Family", "circle"],
  ["Comedy", "stack"],
  ["History", "grid"],
];

interface SharpImage {
  resize(w: number, h: number, o: { fit: "fill" }): SharpImage;
  removeAlpha(): SharpImage;
  raw(): SharpImage;
  toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer }>;
}

function loadSharp() {
  const fromNext = createRequire(
    createRequire(path.join(process.cwd(), "package.json")).resolve("next/package.json"),
  );
  return fromNext("sharp") as (input: Buffer) => SharpImage;
}

const hex = (c: number[]) =>
  "#" +
  c
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
const luminance = ([r, g, b]: number[]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const saturation = ([r, g, b]: number[]) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;

async function palette(d: Details): Promise<FilmPalette> {
  const res = await fetch(`${IMG}/w92${d.poster_path}`);
  const { data } = await loadSharp()(Buffer.from(await res.arrayBuffer()))
    .resize(24, 36, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buckets = new Map<number, { n: number; sum: number[] }>();
  for (let i = 0; i < data.length; i += 3) {
    const key = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5);
    const b = buckets.get(key) ?? buckets.set(key, { n: 0, sum: [0, 0, 0] }).get(key)!;
    b.n++;
    for (let k = 0; k < 3; k++) b.sum[k] += data[i + k];
  }
  const colours = [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .map((b) => ({ n: b.n, rgb: b.sum.map((s) => s / b.n) }));
  const ground = colours[0].rgb;
  const accent =
    colours
      .filter((c) => distance(c.rgb, ground) > 90)
      .sort((a, b) => b.n * (0.3 + saturation(b.rgb)) - a.n * (0.3 + saturation(a.rgb)))[0]?.rgb ??
    (luminance(ground) > 0.5 ? [200, 35, 27] : [244, 217, 168]);
  const genres = d.genres.map((g) => g.name);
  return {
    ground: hex(ground),
    ink: luminance(ground) > 0.55 ? "#141210" : "#F7F3EC",
    accent: hex(accent),
    motif: MOTIFS.find(([g]) => genres.includes(g))?.[1] ?? "horizon",
  };
}

const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function bucket(lang: string) {
  return SOUTH.includes(lang) ? "south" : ["hi", "en", "gu"].includes(lang) ? lang : "other";
}

function choose(
  films: (Details & { inDate: string })[],
  total: number,
  quota: Record<string, number>,
) {
  const sorted = [...films].sort((a, b) => b.popularity - a.popularity);
  const picked = Object.entries(quota).flatMap(([b, n]) =>
    sorted.filter((f) => bucket(f.original_language) === b).slice(0, n),
  );
  for (const f of sorted) if (picked.length < total && !picked.includes(f)) picked.push(f);
  return picked.slice(0, total).sort((a, b) => b.popularity - a.popularity);
}

async function main() {
  const nowFrom = addDaysKey(TODAY, -56);
  const soonTo = addDaysKey(TODAY, 120);
  const discover = (lang: string, gte: string, lte: string) =>
    pages(
      "/discover/movie",
      {
        region: "IN",
        with_original_language: lang,
        "release_date.gte": gte,
        "release_date.lte": lte,
        with_release_type: "2|3",
        sort_by: "popularity.desc",
        include_adult: "false",
      },
      2,
    );
  const lists = await Promise.all([
    pages("/movie/now_playing", { region: "IN" }, 4),
    pages("/movie/upcoming", { region: "IN" }, 4),
    ...DISCOVER.flatMap((l) => [
      discover(l, nowFrom, TODAY),
      discover(l, addDaysKey(TODAY, 1), soonTo),
    ]),
  ]);
  const ids = [...new Set(lists.flat().map((m) => m.id))];
  console.log(`Fetching details for ${ids.length} candidates…`);

  const detail = (id: number) =>
    tmdb<Details>(`/movie/${id}`, {
      append_to_response: "credits,videos,release_dates,images,translations,alternative_titles",
      include_image_language: "en,null",
      include_video_language: "en,hi,ta,te,ml,kn,gu,null",
    }).catch(() => null);
  const details = await mapLimit(ids, 8, detail);
  const usable = details
    .filter(
      (d): d is Details =>
        !!d && !!d.poster_path && !!d.overview && !d.genres.some((g) => g.name === "Documentary"),
    )
    .map((d) => ({
      ...d,
      title: d.title.replace(/\s+/g, " ").trim(),
      genres: d.genres.length ? d.genres : [{ name: "Drama" }],
      inDate: indiaRelease(d).date,
    }))
    .filter((d) => !!d.inDate);

  const now = usable.filter(
    (d) => d.inDate <= TODAY && d.inDate >= nowFrom && (d.runtime ?? 0) >= 70,
  );
  const soon = usable.filter((d) => d.inDate > TODAY && d.inDate <= soonTo);
  const pickedNow = choose(now, NOW_SHOWING, { hi: 5, en: 5, south: 4, gu: 1, other: 1 });
  const pickedSoon = choose(soon, COMING_SOON, { hi: 2, en: 2, south: 1, gu: 1 });

  const classics = (
    await mapLimit(CLASSICS, 3, async ([query, year]) => {
      const hit = (await tmdb<{ results: ListItem[] }>("/search/movie", { query, year }))
        .results[0];
      return hit ? detail(hit.id) : null;
    })
  )
    .filter((d): d is Details => !!d?.poster_path && !!d.overview)
    .map((d, i) => ({
      ...d,
      title: d.title.replace(/\s+/g, " ").trim(),
      genres: d.genres.length ? d.genres : [{ name: "Drama" }],
      inDate: i % 3 === 2 ? addDaysKey(TODAY, 9 + i) : addDaysKey(TODAY, -2 - i),
    }));
  const popular = [...pickedNow].sort((a, b) => b.popularity - a.popularity);
  const median = popular[Math.floor(popular.length / 2)]?.popularity || 1;
  const bigIds = new Set(
    [...popular.slice(0, 5), ...pickedNow.filter((d) => d.budget >= 80_000_000)].map((d) => d.id),
  );
  const slugs = new Set<string>();
  pickedNow.push(...classics.filter((d) => d.inDate <= TODAY));
  pickedSoon.push(...classics.filter((d) => d.inDate > TODAY));

  const films: SnapshotFilm[] = [];
  for (const d of [...pickedNow, ...pickedSoon]) {
    const status = d.inDate <= TODAY ? "now_showing" : "coming_soon";
    const hi = translation(d, "hi");
    const gu = translation(d, "gu");
    const cert = certificate(d, indiaRelease(d).cert);
    const titleLocal: SnapshotFilm["titleLocal"] = {};
    const hiTitle = [hi.title, d.original_title].find((t) => t && DEVANAGARI.test(t));
    const guTitle = [gu.title, d.original_title].find((t) => t && GUJARATI.test(t));
    if (hiTitle) titleLocal.hi = hiTitle;
    if (guTitle) titleLocal.gu = guTitle;
    if (TAMIL.test(d.original_title)) titleLocal.ta = d.original_title;
    const title = LATIN.test(d.title)
      ? d.title
      : (d.alternative_titles.titles.find((t) => LATIN.test(t.title))?.title ?? d.title);
    let slug = slugify(title) || `film-${d.id}`;
    if (slugs.has(slug)) slug = `${slug}-${d.inDate.slice(0, 4)}`;
    slugs.add(slug);
    const backdrop =
      d.images.backdrops
        .filter((b) => b.iso_639_1 === null)
        .sort((a, b) => b.vote_average - a.vote_average)[0]?.file_path ?? d.backdrop_path;
    const firstSentence = d.overview.split(/(?<=[.!?])\s/)[0];
    films.push({
      tmdbId: d.id,
      slug,
      title,
      titleLocal,
      aliases: aliases({ ...d, title }),
      tagline:
        d.tagline ||
        (firstSentence.length <= 120
          ? firstSentence
          : firstSentence.slice(0, 100).replace(/\s+\S*$/, "") + "…"),
      synopsis: { en: d.overview, hi: hi.overview || d.overview, gu: gu.overview || d.overview },
      genres: d.genres.map((g) => g.name),
      originalLanguage: LANGUAGES[d.original_language] ?? d.original_language,
      languages: languages(d.original_language),
      formats: formats(d, bigIds.has(d.id) || (status === "coming_soon" && d.budget >= 80_000_000)),
      runtimeMin: d.runtime || (bucket(d.original_language) === "en" ? 125 : 145),
      certificate: cert,
      status,
      releaseDate: d.inDate,
      isReRelease: classics.includes(d),
      cast: d.credits.cast
        .sort((a, b) => a.order - b.order)
        .slice(0, 8)
        .map((c) => ({ name: c.name, role: c.character })),
      crew: crew(d),
      palette: await palette(d),
      posterUrl: `${IMG}/w780${d.poster_path}`,
      backdropUrl: backdrop ? `${IMG}/w1280${backdrop}` : null,
      trailerUrl: trailer(d),
      rating: d.vote_count >= 5 ? Math.round(d.vote_average * 10) : null,
      weight:
        status === "now_showing" && !classics.includes(d)
          ? Math.round(Math.min(2.2, Math.max(0.5, d.popularity / median)) * 100) / 100
          : 1,
    });
  }

  await writeFile(OUT, JSON.stringify(films, null, 2) + "\n");
  console.log(`Wrote ${films.length} films to scripts/films.snapshot.json`);
  for (const f of films)
    console.log(
      `  ${f.status === "now_showing" ? "now " : "soon"}  ${f.releaseDate}  ${f.originalLanguage.padEnd(9)} ${f.title}`,
    );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
