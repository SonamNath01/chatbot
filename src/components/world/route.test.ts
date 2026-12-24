import { describe, expect, it } from "vitest";
import { beats, filmOn, FIRST, linger } from "./route";

describe("the one-take scroll", () => {
  it("shows no film before the screen burns and stops at each one in order", () => {
    const at = (beat: number) => filmOn(beat / beats(7), 7);
    expect(at(0)).toBe(-1);
    expect(at(1.5)).toBe(-1);
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => at(FIRST + i))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(filmOn(1, 7)).toBe(6);
  });

  it("never moves the camera backwards and lands exactly on every stop", () => {
    let last = 0;
    for (let x = 0; x <= 6; x += 0.01) {
      expect(linger(x)).toBeGreaterThanOrEqual(last);
      last = linger(x);
    }
    expect([1, 2, 3].map(linger)).toEqual([1, 2, 3]);
  });
});
