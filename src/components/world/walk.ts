import type { Hall, PlacedSeat } from "./hall";

const AISLE_RUN = 3.2;
const LEGROOM = 0.42;
const SPEED = 1.5;

export interface Walk {
  aisle: number;
  row: number;
  z: number;
  along: number;
  length: number;
  seconds: number;
}

/** The way in from the nearest aisle: down the steps, along the row, into the seat. */
export function walkTo(hall: Hall, seat: PlacedSeat): Walk {
  const xs = hall.seats
    .filter((s) => s.y === seat.y)
    .map((s) => s.px)
    .sort((a, b) => a - b);
  const aisles = [xs[0] - 0.75, xs[xs.length - 1] + 0.75];
  xs.forEach((x, i) => i && x - xs[i - 1] > 1.1 && aisles.push((x + xs[i - 1]) / 2));
  const aisle = aisles.reduce((a, b) => (Math.abs(b - seat.px) < Math.abs(a - seat.px) ? b : a));
  const along = Math.abs(seat.px - aisle);
  const length = AISLE_RUN + along + 0.6;
  return { aisle, row: seat.py, z: seat.pz - LEGROOM, along, length, seconds: length / SPEED };
}

const heightAt = (hall: Hall, z: number) => {
  const { rows } = hall;
  const i = rows.findIndex((r) => r.z > z);
  if (i < 0) return rows[rows.length - 1].y;
  if (i === 0) return rows[0].y;
  const a = rows[i - 1];
  const b = rows[i];
  return a.y + ((b.y - a.y) * (z - a.z)) / (b.z - a.z);
};

/** Where someone is at `p`, from 0 (top of the aisle) to 1 (seated). */
export function walkAt(hall: Hall, seat: PlacedSeat, w: Walk, p: number) {
  const d = p * w.length;
  const down = Math.min(1, d / AISLE_RUN);
  const across = Math.min(1, Math.max(0, d - AISLE_RUN) / (w.along || 1));
  const settle = Math.min(1, Math.max(0, d - AISLE_RUN - w.along) / 0.6);
  const z = w.z + (1 - down) * (AISLE_RUN - LEGROOM);
  const bob = settle ? 0 : Math.abs(Math.sin(d * 4.2)) * 0.035;
  const side = Math.sign(w.aisle - seat.px);
  return {
    x: w.aisle + (seat.px - w.aisle) * across,
    y: (down < 1 ? heightAt(hall, z) : w.row) + (1 - settle) * 0.42 + bob,
    z: z + settle * LEGROOM,
    turn: down < 1 || settle ? side * 1.3 * (down < 1 ? 0 : 1 - settle) : side * 1.3,
  };
}

/** How much of the evening's audience is in, from the minutes left before the next show. */
export const audienceIn = (minutes: number | null) =>
  minutes === null || minutes > 40 ? 0.45 : minutes <= 0 ? 1 : 0.45 + 0.55 * (1 - minutes / 40);
