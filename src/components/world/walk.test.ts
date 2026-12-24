import { expect, it } from "vitest";
import { buildHall } from "./hall";
import { audienceIn, walkAt, walkTo } from "./walk";

const seats = [0, 1, 2, 5, 6, 7].flatMap((x) =>
  [0, 1, 2].map((y) => ({
    id: `${y}-${x}`,
    label: "",
    x,
    y,
    category: "classic" as const,
    state: "free" as const,
  })),
);
const hall = buildHall({ key: "t", columns: 8, seats });

it("walks from the nearest aisle and ends exactly in the seat", () => {
  for (const s of hall.seats) {
    const w = walkTo(hall, s);
    const end = walkAt(hall, s, w, 1);
    expect(end.x).toBeCloseTo(s.px);
    expect(end.y).toBeCloseTo(s.py);
    expect(end.z).toBeCloseTo(s.pz);
    expect(end.turn).toBeCloseTo(0);
    expect(Math.abs(walkAt(hall, s, w, 0).x)).toBeLessThan(hall.halfWidth);
    expect(walkAt(hall, s, w, 0).z).toBeLessThan(hall.length);
  }
  const inner = hall.seats.find((s) => s.id === "1-2")!;
  expect(walkTo(hall, inner).along).toBeLessThan(1.3);
});

it("fills the hall as the show gets closer", () => {
  expect(audienceIn(null)).toBe(0.45);
  expect(audienceIn(20)).toBeGreaterThan(audienceIn(35));
  expect(audienceIn(0)).toBe(1);
});
