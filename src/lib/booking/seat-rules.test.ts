import { describe, expect, it } from "vitest";
import type { SeatMapData, SeatMapSeat } from "@/lib/types";
import { seatAriaLabel, strandedSingles, suggestBestSeats } from "./seat-rules";

function map(rows: string[]): Pick<SeatMapData, "seats" | "rows" | "screen"> {
  const seats: SeatMapSeat[] = [];
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      if (ch === " ") return;
      seats.push({
        id: `${y}-${x}`,
        label: `${"ABCDEFGH"[y]}${x + 1}`,
        row: "ABCDEFGH"[y],
        number: x + 1,
        category: "prime",
        x,
        y,
        pricePaise: 30000,
        state: ch === "x" ? "booked" : "available",
      });
    }),
  );
  return {
    seats,
    rows: rows.map((_, y) => ({ label: "ABCDEFGH"[y], y })),
    screen: {
      id: "s",
      name: "S",
      number: 1,
      columns: rows[0].length,
      rowCount: rows.length,
      aisles: [],
    },
  };
}

describe("strandedSingles", () => {
  it("flags a single gap between selection and a taken seat", () => {
    const m = map(["x.....x"]);
    expect(strandedSingles(m, ["0-2", "0-3"])).toEqual(["A2"]);
  });
  it("flags a single gap at the row edge", () =>
    expect(strandedSingles(map(["......"]), ["0-1"])).toEqual(["A1"]));
  it("doesn't flag when two seats remain", () =>
    expect(strandedSingles(map(["x......"]), ["0-3"])).toEqual([]));
  it("treats aisles as edges", () =>
    expect(strandedSingles(map(["... ..."]), ["0-0", "0-1"])).toEqual(["A3"]));
});

describe("suggestBestSeats", () => {
  it("finds a contiguous block near the sweet spot", () => {
    const m = map(["..........", "..........", "..........", "..........", ".........."]);
    const best = suggestBestSeats(m, 2);
    expect(best).toHaveLength(2);
    expect(best[0].y).toBe(best[1].y);
    expect(Math.abs(best[1].x - best[0].x)).toBe(1);
    expect(best[0].row).toBe("D");
  });
  it("never spans an aisle or a taken seat", () => {
    const best = suggestBestSeats(map(["xx. .xx"]), 2);
    expect(best).toEqual([]);
  });
  it("returns scattered seats when together=false and no block exists", () =>
    expect(suggestBestSeats(map(["x.x.x"]), 2, { together: false })).toHaveLength(2));
});

it("builds screen-reader labels", () => {
  expect(
    seatAriaLabel({
      row: "F",
      number: 12,
      category: "recliner",
      pricePaise: 45000,
      state: "available",
    }),
  ).toBe("Row F, seat 12, Recliner, ₹450, available");
});
