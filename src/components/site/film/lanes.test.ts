import { expect, test } from "vitest";
import { rowsOf } from "../films/wall";
import { lanesOf, type BoardShow } from "./showtimes";

const show = (start: number, end: number) => ({ start, end }) as BoardShow;

test("overlapping shows never share a lane and free lanes are reused", () => {
  const { at, lanes } = lanesOf([show(790, 960), show(780, 950), show(960, 1100), show(955, 990)]);
  expect(lanes).toBe(2);
  expect(at.map((x) => [x.s.start, x.lane])).toEqual([
    [780, 0],
    [790, 1],
    [955, 0],
    [960, 1],
  ]);
});

test("the wall splits films into even rows and keeps every film", () => {
  const rows = rowsOf([...Array(24).keys()], 7);
  expect(rows.map((r) => r.length)).toEqual([8, 8, 8]);
  expect(rowsOf([1], 7)).toEqual([[1]]);
  expect(rowsOf([...Array(11).keys()], 7).flat()).toHaveLength(11);
});
