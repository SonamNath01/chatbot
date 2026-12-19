export interface ShowHistory {
  startsAt: Date;
  cityId: string;
  filmId: string;
  language: string;
  capacity: number;
  sold: number;
}

export interface ShowTarget {
  startsAt: Date;
  cityId: string;
  filmId: string;
  language: string;
}

const HALF_LIFE_DAYS = 7;
const hourBucket = (d: Date, minuteOf: (d: Date) => number) => Math.floor(minuteOf(d) / 180);

function weightedRate(rows: ShowHistory[], now: Date) {
  let w = 0;
  let sum = 0;
  for (const r of rows) {
    if (!r.capacity) continue;
    const ageDays = (now.getTime() - r.startsAt.getTime()) / 86400_000;
    const k = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    w += k;
    sum += k * Math.min(1, r.sold / r.capacity);
  }
  return w ? { rate: sum / w, weight: w } : null;
}

/**
 * Expected final occupancy (0–1) for a show. Recent similar shows count most (7-day half-life):
 * same film, city and language first, then the city's same weekday and time slot, then the city overall.
 * A film's week-on-week trend nudges the result. No ML: a weighted average anyone can check.
 */
export function forecastShow(
  target: ShowTarget,
  history: ShowHistory[],
  opts: { now?: Date; dayOf: (d: Date) => number; minuteOf: (d: Date) => number },
) {
  const now = opts.now ?? new Date();
  const past = history.filter((h) => h.startsAt < now);
  const slot = (h: ShowHistory) =>
    opts.dayOf(h.startsAt) === opts.dayOf(target.startsAt) &&
    hourBucket(h.startsAt, opts.minuteOf) === hourBucket(target.startsAt, opts.minuteOf);
  const levels: [string, ShowHistory[]][] = [
    [
      "film",
      past.filter(
        (h) =>
          h.filmId === target.filmId &&
          h.cityId === target.cityId &&
          h.language === target.language,
      ),
    ],
    ["slot", past.filter((h) => h.cityId === target.cityId && slot(h))],
    ["city", past.filter((h) => h.cityId === target.cityId)],
  ];
  const found = levels
    .map(([basis, rows]) => ({ basis, r: weightedRate(rows, now), n: rows.length }))
    .find((l) => l.r && l.n >= 2);
  if (!found?.r) return { occupancy: 0.3, basis: "default", samples: 0, busy: false };

  const film = past.filter((h) => h.filmId === target.filmId && h.cityId === target.cityId);
  const week = (from: number, to: number) =>
    weightedRate(
      film.filter((h) => {
        const age = (now.getTime() - h.startsAt.getTime()) / 86400_000;
        return age >= from && age < to;
      }),
      now,
    );
  const recent = week(0, 7);
  const before = week(7, 14);
  const trend =
    recent && before && before.rate > 0
      ? Math.min(1.4, Math.max(0.6, recent.rate / before.rate))
      : 1;
  const slotRate = weightedRate(levels[1][1], now)?.rate;
  const cityRate = weightedRate(levels[2][1], now)?.rate;
  const slotLift =
    found.basis === "film" && slotRate && cityRate
      ? Math.min(1.5, Math.max(0.6, slotRate / cityRate))
      : 1;
  const occupancy = Math.min(1, found.r.rate * trend * slotLift);
  return { occupancy, basis: found.basis, samples: found.n, busy: occupancy >= 0.7 };
}

/** Coupon size for a show expected to be half-empty: emptier shows get a bigger nudge. */
export function emptyShowDiscount(expected: number) {
  if (expected >= 0.5) return 0;
  if (expected >= 0.35) return 10;
  if (expected >= 0.2) return 15;
  return 20;
}
