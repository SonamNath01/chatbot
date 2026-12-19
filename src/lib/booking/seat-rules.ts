import type { SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";

const free = (s: SeatMapSeat, selected: Set<string>) =>
  s.state === "available" && !selected.has(s.id) && !s.mine;

/** Seats in a row ordered left→right, split into runs at aisles/gaps (x not contiguous). */
function rowRuns(seats: SeatMapSeat[]) {
  const byRow = new Map<string, SeatMapSeat[]>();
  for (const s of seats) (byRow.get(s.row) ?? byRow.set(s.row, []).get(s.row)!).push(s);
  const runs: SeatMapSeat[][] = [];
  for (const row of byRow.values()) {
    row.sort((a, b) => a.x - b.x);
    let run: SeatMapSeat[] = [];
    for (const s of row) {
      if (run.length && s.x !== run[run.length - 1].x + 1) {
        runs.push(run);
        run = [];
      }
      run.push(s);
    }
    if (run.length) runs.push(run);
  }
  return runs;
}

/**
 * Returns labels of single free seats that the selection would strand between
 * selected seats and taken seats / run edges. Used to warn before continuing.
 */
export function strandedSingles(map: Pick<SeatMapData, "seats">, selectedIds: string[]): string[] {
  const selected = new Set(selectedIds);
  const out: string[] = [];
  for (const run of rowRuns(map.seats)) {
    if (!run.some((s) => selected.has(s.id))) continue;
    run.forEach((s, i) => {
      if (!free(s, selected)) return;
      const left = run[i - 1];
      const right = run[i + 1];
      const leftBlocked = !left || !free(left, selected);
      const rightBlocked = !right || !free(right, selected);
      const touchesSelection = (left && selected.has(left.id)) || (right && selected.has(right.id));
      if (leftBlocked && rightBlocked && touchesSelection) out.push(s.label);
    });
  }
  return out;
}

/**
 * Best available block of `count` adjacent seats in the same row and category.
 * Scores by distance from the ideal viewing point (row ~65% back, centred).
 */
export function suggestBestSeats(
  map: Pick<SeatMapData, "seats" | "rows" | "screen">,
  count: number,
  opts: { category?: SeatCategory; together?: boolean } = {},
): SeatMapSeat[] {
  const together = opts.together ?? true;
  const rowsY = map.rows.map((r) => r.y);
  const minY = Math.min(...rowsY);
  const maxY = Math.max(...rowsY);
  const idealY = minY + (maxY - minY) * 0.65;
  const centreX = (map.screen.columns - 1) / 2;
  const ok = (s: SeatMapSeat) =>
    s.state === "available" &&
    (opts.category
      ? s.category === opts.category
      : s.category !== "wheelchair" && s.category !== "companion");

  let best: { seats: SeatMapSeat[]; score: number } | null = null;
  for (const run of rowRuns(map.seats)) {
    for (let i = 0; i + count <= run.length; i++) {
      const block = run.slice(i, i + count);
      if (!block.every(ok)) continue;
      if (new Set(block.map((s) => s.category)).size > 1) continue;
      const midX = (block[0].x + block[block.length - 1].x) / 2;
      const y = block[0].y;
      let score = Math.abs(y - idealY) * 1.4 + Math.abs(midX - centreX);
      const leftOut = run[i - 1];
      const rightOut = run[i + count];
      const strandsLeft = leftOut && ok(leftOut) && (!run[i - 2] || !ok(run[i - 2]));
      const strandsRight =
        rightOut && ok(rightOut) && (!run[i + count + 1] || !ok(run[i + count + 1]));
      if (strandsLeft) score += 3;
      if (strandsRight) score += 3;
      if (!best || score < best.score) best = { seats: block, score };
    }
  }
  if (best || together) return best?.seats ?? [];
  return map.seats
    .filter(ok)
    .sort(
      (a, b) =>
        Math.abs(a.y - idealY) * 1.4 +
        Math.abs(a.x - centreX) -
        (Math.abs(b.y - idealY) * 1.4 + Math.abs(b.x - centreX)),
    )
    .slice(0, count);
}

export function seatAriaLabel(
  s: Pick<SeatMapSeat, "row" | "number" | "category" | "pricePaise" | "state">,
  selected = false,
) {
  const cat = {
    classic: "Classic",
    prime: "Prime",
    recliner: "Recliner",
    wheelchair: "Wheelchair space",
    companion: "Companion seat",
  }[s.category];
  const state = selected
    ? "selected"
    : s.state === "held"
      ? "held by another guest"
      : s.state === "booked"
        ? "booked"
        : s.state === "blocked"
          ? "not available"
          : "available";
  return `Row ${s.row}, seat ${s.number}, ${cat}, ₹${Math.round(s.pricePaise / 100)}, ${state}`;
}
