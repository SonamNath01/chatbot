type L10n = { en: string; hi: string; gu: string };

/* ---------- Film filters ---------- */

export type DayPart = "morning" | "afternoon" | "evening" | "night";
export const dayPart = (minuteOfDay: number): DayPart =>
  minuteOfDay < 12 * 60
    ? "morning"
    : minuteOfDay < 17 * 60
      ? "afternoon"
      : minuteOfDay < 21 * 60
        ? "evening"
        : "night";

export const kidFriendly = (certificate: string) => certificate === "U" || certificate === "UA7+";
export const underTwoHours = (runtimeMin: number) => runtimeMin < 120;

/* ---------- Trending and filling fast ---------- */

export interface ShowLoad {
  filmId: string;
  city: string;
  occupancy: number;
  tickets: number;
}

export type FilmTag =
  | { kind: "booked"; percent: number }
  | { kind: "most_booked"; city: string }
  | { kind: "trending" };

/**
 * Tags from today's live load. "80% booked" when a show is at least 80% full; "most booked in
 * <city> today" for each city's top film by tickets (needs a real lead); "trending" for the top
 * three films across the chain.
 */
export function filmTags(loads: ShowLoad[], minTickets = 20) {
  const out: Record<string, FilmTag[]> = {};
  const add = (id: string, t: FilmTag) => (out[id] ??= []).push(t);
  const peak = new Map<string, number>();
  const byCity = new Map<string, Map<string, number>>();
  const chain = new Map<string, number>();
  for (const l of loads) {
    peak.set(l.filmId, Math.max(peak.get(l.filmId) ?? 0, l.occupancy));
    const c = byCity.get(l.city) ?? new Map<string, number>();
    c.set(l.filmId, (c.get(l.filmId) ?? 0) + l.tickets);
    byCity.set(l.city, c);
    chain.set(l.filmId, (chain.get(l.filmId) ?? 0) + l.tickets);
  }
  for (const [id, p] of peak)
    if (p >= 0.8 && p < 1) add(id, { kind: "booked", percent: Math.floor(p * 10) * 10 });
  for (const [city, films] of byCity) {
    const [first, second] = [...films].sort((a, b) => b[1] - a[1]);
    if (first && first[1] >= minTickets && (!second || first[1] > second[1]))
      add(first[0], { kind: "most_booked", city });
  }
  [...chain]
    .filter(([, n]) => n >= minTickets)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .forEach(([id]) => add(id, { kind: "trending" }));
  return out;
}

/* ---------- Service status ---------- */

export type Health = "ok" | "degraded" | "down";
export interface Signal {
  failed: number;
  total: number;
}

/** Failure rate over the last hour. Small samples never raise an alarm on their own. */
export function health({ failed, total }: Signal, minSample = 5): Health {
  if (total < minSample) return "ok";
  const r = failed / total;
  return r >= 0.4 ? "down" : r >= 0.15 ? "degraded" : "ok";
}

export const worst = (...hs: Health[]): Health =>
  hs.includes("down") ? "down" : hs.includes("degraded") ? "degraded" : "ok";

/* ---------- Festivals ---------- */

export interface Festival {
  slug: string;
  name: L10n;
  blurb: L10n;
  from: string;
  to: string;
  offer: string;
  lineup: { languages?: string[]; genres?: string[]; family?: boolean };
}

export const FESTIVALS: Festival[] = [
  {
    slug: "uttarayan",
    name: { en: "Uttarayan", hi: "उत्तरायण", gu: "ઉત્તરાયણ" },
    blurb: {
      en: "Kites by day, films by night. Gujarati picks and family films for the kite-festival week.",
      hi: "दिन में पतंग, रात में फ़िल्म। पतंग उत्सव के हफ़्ते के लिए गुजराती और फ़ैमिली फ़िल्में।",
      gu: "દિવસે પતંગ, રાત્રે ફિલ્મ. પતંગ ઉત્સવના અઠવાડિયા માટે ગુજરાતી અને ફેમિલી ફિલ્મો.",
    },
    from: "2027-01-10",
    to: "2027-01-16",
    offer: "PATANG15",
    lineup: { languages: ["Gujarati"], family: true },
  },
  {
    slug: "eid",
    name: { en: "Eid", hi: "ईद", gu: "ઈદ" },
    blurb: {
      en: "Big Hindi releases, late shows and a little off every ticket for Eid week.",
      hi: "ईद के हफ़्ते में बड़ी हिंदी फ़िल्में, देर रात के शो और हर टिकट पर थोड़ी छूट।",
      gu: "ઈદના અઠવાડિયે મોટી હિન્દી ફિલ્મો, મોડી રાતના શો અને દરેક ટિકિટ પર થોડી છૂટ.",
    },
    from: "2027-03-08",
    to: "2027-03-14",
    offer: "EID2027",
    lineup: { languages: ["Hindi"], genres: ["Action", "Drama", "Romance"] },
  },
  {
    slug: "navratri",
    name: { en: "Navratri", hi: "नवरात्रि", gu: "નવરાત્રિ" },
    blurb: {
      en: "Nine nights of garba. Catch a matinee first: Gujarati films and family favourites.",
      hi: "गरबा की नौ रातें। पहले एक मैटिनी देखिए: गुजराती और फ़ैमिली फ़िल्में।",
      gu: "ગરબાની નવ રાત. પહેલાં એક મેટિની જુઓ: ગુજરાતી અને ફેમિલી ફિલ્મો.",
    },
    from: "2027-09-30",
    to: "2027-10-09",
    offer: "GARBA20",
    lineup: { languages: ["Gujarati"], family: true },
  },
  {
    slug: "diwali",
    name: { en: "Diwali", hi: "दिवाली", gu: "દિવાળી" },
    blurb: {
      en: "The biggest week of the year. Family films, the season's big releases and a family-ticket deal.",
      hi: "साल का सबसे बड़ा हफ़्ता। फ़ैमिली फ़िल्में, सीज़न की बड़ी फ़िल्में और फ़ैमिली टिकट ऑफ़र।",
      gu: "વર્ષનું સૌથી મોટું અઠવાડિયું. ફેમિલી ફિલ્મો, સીઝનની મોટી ફિલ્મો અને ફેમિલી ટિકિટ ઑફર.",
    },
    from: "2027-10-26",
    to: "2027-11-04",
    offer: "DIWALI25",
    lineup: { family: true, genres: ["Comedy", "Family", "Adventure"] },
  },
];

export function festivalLineup<
  F extends { languages: string[]; genres: string[]; certificate: string; rating: number | null },
>(f: Festival, films: F[], max = 8) {
  const { languages, genres, family } = f.lineup;
  const score = (x: F) =>
    (languages?.some((l) => x.languages.includes(l)) ? 3 : 0) +
    (genres?.some((g) => x.genres.includes(g)) ? 2 : 0) +
    (family && kidFriendly(x.certificate) ? 2 : 0);
  return films
    .map((x) => ({ x, s: score(x) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || (b.x.rating ?? 0) - (a.x.rating ?? 0))
    .slice(0, max)
    .map((r) => r.x);
}

/** Upcoming festivals first (current one on top), then the rest of the year. */
export const festivalsInOrder = (today: string) =>
  [...FESTIVALS].sort(
    (a, b) => (a.to < today ? 1 : 0) - (b.to < today ? 1 : 0) || a.from.localeCompare(b.from),
  );

/* ---------- Venues ---------- */

export interface FamilyInfo {
  babyCare: boolean;
  kidsArea: boolean;
  boosters: number;
  prams: boolean;
}

export const FAMILY: Record<string, FamilyInfo> = {
  "ahmedabad-sindhu-bhavan": { babyCare: true, kidsArea: false, boosters: 40, prams: true },
  "surat-vesu": { babyCare: true, kidsArea: true, boosters: 30, prams: true },
  "vadodara-alkapuri": { babyCare: false, kidsArea: false, boosters: 20, prams: true },
  "rajkot-race-course": { babyCare: true, kidsArea: true, boosters: 24, prams: false },
};
export const NO_FAMILY: FamilyInfo = {
  babyCare: false,
  kidsArea: false,
  boosters: 0,
  prams: false,
};

/* ---------- Pre-show checklist ---------- */

export type CheckItem = "id" | "glasses" | "arrive" | "parking" | "kids" | "wheelchair";

export function checklist(s: { certificate: string; format: string; hasWheelchairSeat?: boolean }) {
  const out: CheckItem[] = [];
  if (s.certificate === "A") out.push("id");
  if (s.format === "3d") out.push("glasses");
  out.push("arrive", "parking");
  if (s.certificate === "U" || s.certificate === "UA7+") out.push("kids");
  if (s.hasWheelchairSeat) out.push("wheelchair");
  return out;
}

/* ---------- Reference numbers ---------- */

export function caseRef(prefix: string, rnd: () => number = Math.random) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return `${prefix}-${Array.from({ length: 6 }, () => abc[Math.floor(rnd() * abc.length)]).join("")}`;
}

export const RTL_LOCALES = new Set(["ur", "ar", "fa", "he", "sd", "ks"]);
export const dirOf = (locale: string) => (RTL_LOCALES.has(locale) ? "rtl" : "ltr");

/** In-cinema help is open from 30 minutes before the show until it ends. */
export const helpWindowOpen = (startsAt: Date, endsAt: Date, now = Date.now()) =>
  now >= startsAt.getTime() - 30 * 60_000 && now <= endsAt.getTime();
