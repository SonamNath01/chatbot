import type { FilmFormat } from "@/lib/types";

const MOODS: [RegExp, string[]][] = [
  [
    /\b(fun|funny|laugh|light|happy|chill|comedy|hasna|hasi|mazedaar|majedar|majja|hasvu)\b|हँस|हंस|મજા|હસ/i,
    ["Comedy", "Family", "Animation"],
  ],
  [
    /\b(thrill|thrilling|excit\w*|action|adrenaline|mass|dhamaka|josh|fight)\b|एक्शन|ધમાકેદાર/i,
    ["Action", "Thriller", "Adventure"],
  ],
  [/\b(scary|scare|horror|spooky|ghost|dar|darr|bhoot|bik)\b|डर|भूत|ડર|ભૂત/i, ["Horror", "Thriller"]],
  [
    /\b(sad|emotional|cry|feel good|heart\w*|touching|rona)\b|भावुक|ભાવુક/i,
    ["Drama", "Romance", "Family"],
  ],
  [/\b(romantic|romance|date|love|pyaar|prem)\b|प्यार|પ્રેમ/i, ["Romance", "Drama", "Comedy"]],
  [
    /\b(think\w*|mind|clever|smart|mystery|suspense)\b|रहस्य|રહસ્ય/i,
    ["Mystery", "Thriller", "Crime", "Science Fiction"],
  ],
  [/\b(space|sci-?fi|future|fantasy|magic|epic)\b/i, ["Science Fiction", "Fantasy", "Adventure"]],
  [/\b(true story|history|historical|biopic|real)\b|इतिहास|ઇતિહાસ/i, ["History", "Drama"]],
];
const FAMILY =
  /\b(family|kids?|children|bachche|bachcha|chhokra|parivar)\b|परिवार|बच्च|પરિવાર|બાળક/i;
const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Mystery",
  "Romance",
  "Science Fiction",
  "Thriller",
];

export interface ChoicePrefs {
  genres: string[];
  language?: string | null;
  format?: FilmFormat | null;
  maxPricePaise?: number | null;
  family?: boolean;
}

/** Moods and genres named in free text, in any of our core languages. */
export function prefsFromText(text: string): Pick<ChoicePrefs, "genres" | "family"> {
  const genres = new Set<string>();
  for (const [re, gs] of MOODS) if (re.test(text)) gs.forEach((g) => genres.add(g));
  for (const g of GENRES) if (new RegExp(`\\b${g}\\b`, "i").test(text)) genres.add(g);
  const family = FAMILY.test(text);
  if (family) ["Family", "Animation", "Comedy"].forEach((g) => genres.add(g));
  return { genres: [...genres], family };
}

export interface FilmLite {
  id: string;
  genres: string[];
  languages: string[];
  formats: string[];
  certificate: string;
  rating?: number | null;
}

export interface ShowLite {
  id: string;
  filmId: string;
  startsAt: Date;
  format: string;
  language: string;
  minPricePaise: number;
  occupancy: number;
  soldOut: boolean;
  capacity: number;
  taken: number;
}

/** Films that have a bookable show, ranked by how well they fit. Kid-unsafe certificates drop out for families. */
export function rankFilms<F extends FilmLite, S extends ShowLite>(
  films: F[],
  shows: S[],
  p: ChoicePrefs,
) {
  return films
    .map((f) => {
      const mine = shows.filter(
        (s) =>
          s.filmId === f.id &&
          !s.soldOut &&
          (!p.format || s.format === p.format) &&
          (!p.language || s.language.toLowerCase() === p.language.toLowerCase()) &&
          (!p.maxPricePaise || s.minPricePaise <= p.maxPricePaise),
      );
      if (!mine.length) return null;
      if (p.family && (f.certificate === "A" || f.certificate === "UA16+")) return null;
      const overlap = f.genres.filter((g) => p.genres.includes(g)).length;
      if (p.genres.length && !overlap) return null;
      const score =
        overlap * 3 + (f.rating ?? 0) / 20 + (p.family && f.certificate === "U" ? 1 : 0);
      return { film: f, score, shows: mine };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.score - a.score);
}

export interface PlanPrefs {
  count: number;
  fromMinute?: number;
  toMinute?: number;
  maxPricePaise?: number | null;
  format?: FilmFormat | null;
}

/** The best show for a group: fits the window and budget, has room for everyone, earliest start, calmer halls first. */
export function pickShow<S extends ShowLite>(
  shows: S[],
  p: PlanPrefs,
  minuteOf: (d: Date) => number,
): S | null {
  return (
    shows
      .filter((s) => {
        const m = minuteOf(s.startsAt);
        return (
          !s.soldOut &&
          s.capacity - s.taken >= p.count &&
          (p.fromMinute == null || m >= p.fromMinute) &&
          (p.toMinute == null || m <= p.toMinute) &&
          (!p.maxPricePaise || s.minPricePaise <= p.maxPricePaise) &&
          (!p.format || s.format === p.format)
        );
      })
      .sort((a, b) => +a.startsAt - +b.startsAt || a.occupancy - b.occupancy)[0] ?? null
  );
}
