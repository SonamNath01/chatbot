import { readFileSync, writeFileSync } from "node:fs";

const envFiles = [
  new URL("../../../.env", import.meta.url),
  "/Users/uday/Developer/Projects/interval-cinema/.env",
];
const key = envFiles
  .map((f) => {
    try {
      return readFileSync(f, "utf8").match(/^TMDB_API_KEY=["']?([^"'\s]+)/m)?.[1];
    } catch {
      return undefined;
    }
  })
  .find(Boolean);
if (!key) {
  console.error("TMDB_API_KEY not set");
  process.exit(1);
}

const bearer = key.startsWith("eyJ");
const get = async (path, params = {}) => {
  const url = new URL("https://api.tmdb.org/3" + path);
  for (const [k, v] of Object.entries({ ...params, ...(bearer ? {} : { api_key: key }) }))
    url.searchParams.set(k, v);
  const res = await fetch(url, { headers: bearer ? { Authorization: `Bearer ${key}` } : {} });
  if (!res.ok) throw new Error(`TMDB ${path} ${res.status}`);
  return res.json();
};

const CERT = {
  U: "U",
  UA: "UA13+",
  "U/A 7+": "UA7+",
  "U/A 13+": "UA13+",
  "U/A 16+": "UA16+",
  A: "A",
};
const LANG = {
  hi: "Hindi",
  en: "English",
  gu: "Gujarati",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  kn: "Kannada",
  mr: "Marathi",
  bn: "Bengali",
  pa: "Punjabi",
  ja: "Japanese",
  ko: "Korean",
};

const detail = async (id) => {
  const d = await get(`/movie/${id}`, {
    append_to_response: "credits,videos,release_dates,translations",
  });
  const inCert = d.release_dates.results
    .find((r) => r.iso_3166_1 === "IN")
    ?.release_dates.find((r) => r.certification)?.certification;
  const trailer =
    d.videos.results.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ||
    d.videos.results.find((v) => v.site === "YouTube" && v.type === "Trailer");
  return {
    slug: `${d.id}-${d.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`,
    tmdbId: d.id,
    title: d.title,
    local: Object.fromEntries(
      ["hi", "gu"]
        .map((l) => [l, d.translations.translations.find((x) => x.iso_639_1 === l)?.data.title])
        .filter(([, v]) => v),
    ),
    tagline: d.tagline || "",
    overview: d.overview,
    genres: d.genres.map((g) => g.name).slice(0, 3),
    runtime: d.runtime || 120,
    cert: CERT[inCert] || inCert || "UA13+",
    lang: LANG[d.original_language] || d.original_language.toUpperCase(),
    languages: [LANG[d.original_language] || d.original_language.toUpperCase()],
    formats: ["2d", "laser"],
    rel: Math.round((new Date(d.release_date) - Date.now()) / 864e5),
    release: d.release_date,
    cast: d.credits.cast
      .slice(0, 8)
      .map((c) => ({ name: c.name, role: c.character, photo: c.profile_path })),
    director: d.credits.crew.find((c) => c.job === "Director")?.name,
    tone: null,
    rating: Math.round(d.vote_average * 10),
    poster: d.poster_path,
    backdrop: d.backdrop_path,
    trailer: trailer?.key || null,
  };
};

const usable = (r) => r.backdrop_path && r.poster_path && !r.adult;
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const global = (
  await get("/movie/now_playing", { region: "IN", language: "en-IN" })
).results.filter(usable);
const indian = (
  await get("/discover/movie", {
    region: "IN",
    with_original_language: "hi|ta|te|ml|gu",
    "release_date.gte": day(-60),
    "release_date.lte": day(0),
    sort_by: "popularity.desc",
  })
).results.filter(usable);
const now = Array.from({ length: 5 }, (_, i) => [global[i], indian[i]])
  .flat()
  .filter(Boolean)
  .filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i)
  .slice(0, 10);
const nowIds = new Set(now.map((r) => r.id));
const soon = (await get("/movie/upcoming", { region: "IN", language: "en-IN" })).results
  .filter((r) => usable(r) && !nowIds.has(r.id) && new Date(r.release_date) > Date.now())
  .slice(0, 4);

const data = {
  now: await Promise.all(now.map((r) => detail(r.id))),
  soon: await Promise.all(soon.map((r) => detail(r.id))),
};
writeFileSync(
  new URL("./tmdb.js", import.meta.url),
  `window.IV_TMDB = ${JSON.stringify(data, null, 1)};\n`,
);
console.log(`wrote ${data.now.length} now showing, ${data.soon.length} coming soon`);
