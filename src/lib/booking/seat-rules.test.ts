import { describe, expect, it } from "vitest";
import type { SeatMapData, SeatMapSeat } from "@/lib/types";
import {
  seatAriaLabel,
  seatHints,
  strandedSingles,
  suggestBestSeats,
  viewFromSeat,
} from "./seat-rules";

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

describe("seat details and view", () => {
  const seats = [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((y) =>
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => ({
      id: `${y}-${x}`,
      label: `${y}${x}`,
      row: String.fromCharCode(65 + y),
      number: x + 1,
      category: "classic" as const,
      x,
      y,
      pricePaise: y > 5 ? 30000 : 20000,
      state: "available" as const,
    })),
  );
  const map = {
    seats,
    rows: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((y) => ({ label: String.fromCharCode(65 + y), y })),
    screen: { id: "s", name: "S", number: 1, columns: 10, rowCount: 9, aisles: [] },
  };
  const at = (row: number, x: number) => seats.find((s) => s.y === row && s.x === x)!;

  it("calls front rows close to the screen and the middle a great view", () => {
    expect(seatHints(at(0, 5), map)).toContain("close_to_screen");
    expect(seatHints(at(6, 5), map)).toContain("great_view");
    expect(seatHints(at(6, 0), map)).toEqual(expect.arrayContaining(["aisle", "side"]));
  });

  it("makes the screen look bigger up front and turns it for side seats", () => {
    expect(viewFromSeat(at(0, 5), map).scale).toBeGreaterThan(viewFromSeat(at(8, 5), map).scale);
    expect(viewFromSeat(at(4, 0), map).rotateY).toBeLessThan(0);
    expect(viewFromSeat(at(4, 9), map).rotateY).toBeGreaterThan(0);
    expect(viewFromSeat(at(0, 5), map).lookUp).toBeGreaterThan(viewFromSeat(at(8, 5), map).lookUp);
  });

  it("finds the best block in a tapped row or under a price", () => {
    expect(suggestBestSeats(map, 3, { row: "B" }).every((s) => s.row === "B")).toBe(true);
    expect(
      suggestBestSeats(map, 2, { maxPricePaise: 20000 }).every((s) => s.pricePaise <= 20000),
    ).toBe(true);
  });
});
