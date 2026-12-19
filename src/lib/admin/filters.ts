import { addDaysKey, fromIST, istDateKey } from "@/lib/time";
import type { StaffContext } from "@/lib/staff";

export interface RangeFilter {
  /** IST date keys, inclusive. */
  fromKey: string;
  toKey: string;
  from: Date;
  /** Exclusive upper bound (start of the day after `toKey`). */
  to: Date;
  cinemaId: string | null;
  days: number;
}

const KEY = /^\d{4}-\d{2}-\d{2}$/;

export const PRESETS = [
  { id: "today", label: "Today", days: 1 },
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
] as const;

/** Parses `from`, `to`, `cinema` search params. Managers and box office are pinned to their own cinema. */
export function parseRange(params: URLSearchParams | Record<string, string | string[] | undefined>, staff?: Pick<StaffContext, "role" | "cinemaId"> | null): RangeFilter {
  const get = (k: string) => {
    if (params instanceof URLSearchParams) return params.get(k) ?? undefined;
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const today = istDateKey();
  let toKey = get("to") && KEY.test(get("to")!) ? get("to")! : today;
  let fromKey = get("from") && KEY.test(get("from")!) ? get("from")! : addDaysKey(toKey, -29);
  if (fromKey > toKey) [fromKey, toKey] = [toKey, fromKey];
  const from = fromIST(fromKey);
  const to = fromIST(addDaysKey(toKey, 1));
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000));
  const requested = get("cinema");
  const pinned = staff && staff.role !== "super_admin" && staff.role !== "analyst" ? staff.cinemaId : null;
  const cinemaId = pinned ?? (requested && /^[0-9a-f-]{36}$/i.test(requested) ? requested : null);
  return { fromKey, toKey, from, to, cinemaId, days };
}

/** The same-length window immediately before `r`, for period-over-period deltas. */
export function previousRange(r: RangeFilter): RangeFilter {
  const toKey = addDaysKey(r.fromKey, -1);
  const fromKey = addDaysKey(toKey, -(r.days - 1));
  return { ...r, fromKey, toKey, from: fromIST(fromKey), to: fromIST(addDaysKey(toKey, 1)) };
}

export function rangeQuery(r: Pick<RangeFilter, "fromKey" | "toKey" | "cinemaId">) {
  const p = new URLSearchParams({ from: r.fromKey, to: r.toKey });
  if (r.cinemaId) p.set("cinema", r.cinemaId);
  return p.toString();
}
