import { addDaysKey, fromIST, istDayOfWeek } from "@/lib/time";

/** Ads, trailers and the interval on top of the film's runtime. */
export const SHOW_EXTRA_MIN = 25;
/** Cleaning time a screen needs between two shows. */
export const TURNAROUND_MIN = 15;
/** Start times before this hour belong to the previous business day (a 00:30 late show). */
export const BUSINESS_DAY_STARTS_HOUR = 6;

export const showEndsAt = (startsAt: Date, runtimeMin: number) =>
  new Date(startsAt.getTime() + (runtimeMin + SHOW_EXTRA_MIN) * 60_000);

export interface Slot {
  id?: string;
  screenId: string;
  startsAt: Date;
  endsAt: Date;
}

export function overlaps(a: Slot, b: Slot, bufferMin = TURNAROUND_MIN) {
  if (a.screenId !== b.screenId || (a.id && a.id === b.id)) return false;
  const buf = bufferMin * 60_000;
  return (
    a.startsAt.getTime() < b.endsAt.getTime() + buf &&
    b.startsAt.getTime() < a.endsAt.getTime() + buf
  );
}

/** Each proposed slot with the existing (and earlier proposed) slots it collides with. */
export function findClashes<T extends Slot, E extends Slot>(
  proposed: T[],
  existing: E[],
  bufferMin = TURNAROUND_MIN,
) {
  return proposed.map((slot, i) => ({
    slot,
    with: [
      ...existing.filter((e) => overlaps(slot, e, bufferMin)),
      ...proposed.slice(0, i).filter((p) => overlaps(slot, p, bufferMin)),
    ] as (E | T)[],
  }));
}

/** Clashing pairs inside one schedule, e.g. a day on the Gantt. */
export function clashingIds<T extends Slot & { id: string }>(
  slots: T[],
  bufferMin = TURNAROUND_MIN,
) {
  const out = new Set<string>();
  const sorted = [...slots].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  for (let i = 0; i < sorted.length; i++)
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].startsAt.getTime() > sorted[i].endsAt.getTime() + bufferMin * 60_000) break;
      if (overlaps(sorted[i], sorted[j], bufferMin)) out.add(sorted[i].id).add(sorted[j].id);
    }
  return out;
}

/** "10:00, 1:30pm, 17:00 21:00" → ["10:00", "13:30", "17:00", "21:00"]. Unreadable parts come back in `invalid`. */
export function parseTimes(input: string) {
  const times = new Set<string>();
  const invalid: string[] = [];
  for (const raw of input.split(/[,;\s]+/).filter(Boolean)) {
    const m = raw.toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm)?$/);
    let h = m ? Number(m[1]) : NaN;
    const min = m?.[2] ? Number(m[2]) : 0;
    if (m?.[3] === "pm" && h < 12) h += 12;
    if (m?.[3] === "am" && h === 12) h = 0;
    if (!m || h > 23 || min > 59 || (m[3] && Number(m[1]) > 12)) {
      invalid.push(raw);
      continue;
    }
    times.add(`${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  }
  const key = (t: string) =>
    (Number(t.slice(0, 2)) < BUSINESS_DAY_STARTS_HOUR ? 24 * 60 : 0) +
    Number(t.slice(0, 2)) * 60 +
    Number(t.slice(3));
  return { times: [...times].sort((a, b) => key(a) - key(b)), invalid };
}

export interface BulkSpec {
  fromKey: string;
  toKey: string;
  /** IST weekdays to include, 0 = Sunday. Empty = every day. */
  days: number[];
  times: string[];
  screenIds: string[];
  runtimeMin: number;
  /** Stop once there are more slots than this. */
  max?: number;
}

/** Expands "every day this week at 10:00, 13:30" into concrete slots. Late times roll onto the next calendar date. */
export function expandBulk(spec: BulkSpec) {
  const out: (Slot & { businessDay: string; time: string })[] = [];
  for (let day = spec.fromKey; day <= spec.toKey; day = addDaysKey(day, 1)) {
    if (spec.days.length && !spec.days.includes(istDayOfWeek(fromIST(day, "12:00")))) continue;
    for (const time of spec.times) {
      const date = Number(time.slice(0, 2)) < BUSINESS_DAY_STARTS_HOUR ? addDaysKey(day, 1) : day;
      const startsAt = fromIST(date, time);
      for (const screenId of spec.screenIds)
        out.push({
          screenId,
          startsAt,
          endsAt: showEndsAt(startsAt, spec.runtimeMin),
          businessDay: day,
          time,
        });
      if (out.length > (spec.max ?? Infinity)) return out;
    }
  }
  return out;
}
