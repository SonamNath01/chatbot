import type { SeatPrefs } from "@/db/tables/account";
import type { SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";

/**
 * Best free block of `count` seats in one row for someone who likes the aisle, the middle,
 * sitting away from the front, or being near the exit (rear corners). Pure and client-safe.
 */
export function preferredSeats(
  map: Pick<SeatMapData, "seats" | "rows" | "screen">,
  count: number,
  prefs: SeatPrefs = {},
  category?: SeatCategory | null,
): SeatMapSeat[] {
  const ys = map.rows.map((r) => r.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const depth = Math.max(1, maxY - minY);
  const centreX = (map.screen.columns - 1) / 2;
  const ok = (s: SeatMapSeat) =>
    s.state === "available" &&
    !s.mine &&
    (category
      ? s.category === category
      : s.category !== "wheelchair" && s.category !== "companion");

  const byRow = new Map<string, SeatMapSeat[]>();
  for (const s of map.seats) (byRow.get(s.row) ?? byRow.set(s.row, []).get(s.row)!).push(s);

  let best: { seats: SeatMapSeat[]; score: number } | null = null;
  for (const row of byRow.values()) {
    row.sort((a, b) => a.x - b.x);
    const runs: SeatMapSeat[][] = [];
    for (const s of row) {
      const last = runs.at(-1);
      if (last && s.x === last[last.length - 1].x + 1) last.push(s);
      else runs.push([s]);
    }
    for (const run of runs)
      for (let i = 0; i + count <= run.length; i++) {
        const block = run.slice(i, i + count);
        if (!block.every(ok) || new Set(block.map((s) => s.category)).size > 1) continue;
        const back = (block[0].y - minY) / depth;
        const midX = (block[0].x + block[count - 1].x) / 2;
        const off = Math.abs(midX - centreX) / Math.max(1, centreX);
        const onAisle = i === 0 || i + count === run.length;
        let score = Math.abs(back - 0.65) * 4 + off * 2;
        if (prefs.middle) score += off * 6;
        if (prefs.aisle && !onAisle) score += 4;
        if (prefs.back && back < 0.4) score += 6;
        if (prefs.exit) score += (1 - back) * 3 + (1 - off) * 3;
        if (!best || score < best.score) best = { seats: block, score };
      }
  }
  return best?.seats ?? [];
}
