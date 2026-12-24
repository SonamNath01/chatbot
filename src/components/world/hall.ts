import type { ScreenLayout, SeatCategory, SeatMapData } from "@/lib/types";

export type HallSeatState = "free" | "taken" | "mine" | "blocked";

export interface HallSeat {
  id: string;
  label: string;
  x: number;
  y: number;
  category: SeatCategory;
  state: HallSeatState;
}
export interface HallSpec {
  key: string;
  columns: number;
  seats: HallSeat[];
}
export interface PlacedSeat extends HallSeat {
  px: number;
  py: number;
  pz: number;
}
export interface Hall {
  key: string;
  seats: PlacedSeat[];
  rows: { z: number; y: number }[];
  halfWidth: number;
  height: number;
  length: number;
  screen: { w: number; h: number; cy: number };
}

const SEAT_PITCH = 0.64;
const ROW_PITCH = 1.16;
const FIRST_ROW = 5.4;
export const EYE = 1.2;

const rake = (y: number) => y * 0.24 + y * y * 0.009;

/** Turns a seat grid into a hall in metres: x across, z away from the screen, y up. */
export function buildHall(spec: HallSpec): Hall {
  const mid = (spec.columns - 1) / 2;
  const across = spec.columns * SEAT_PITCH;
  const seats = spec.seats.map((s) => ({
    ...s,
    px: (s.x - mid) * SEAT_PITCH,
    py: rake(s.y),
    pz: FIRST_ROW + s.y * ROW_PITCH,
  }));
  const ys = [...new Set(spec.seats.map((s) => s.y))].sort((a, b) => a - b);
  const rows = ys.map((y) => ({ z: FIRST_ROW + y * ROW_PITCH, y: rake(y) }));
  const last = rows[rows.length - 1] ?? { z: 12, y: 2 };
  const w = Math.min(19, Math.max(9.6, across * 0.94));
  const h = (w * 9) / 16;
  const cy = 1.15 + h / 2;
  return {
    key: spec.key,
    seats,
    rows,
    halfWidth: Math.max(across, w) / 2 + 1.5,
    height: Math.max(cy + h / 2 + 1.5, last.y + 3.6),
    length: last.z + 3.2,
    screen: { w, h, cy },
  };
}

export const hallFromMap = (map: SeatMapData): HallSpec => ({
  key: map.screen.id,
  columns: map.screen.columns,
  seats: map.seats.map((s) => ({
    id: s.id,
    label: s.label,
    x: s.x,
    y: s.y,
    category: s.category,
    state: s.mine
      ? "mine"
      : s.state === "available"
        ? "free"
        : s.state === "blocked"
          ? "blocked"
          : "taken",
  })),
});

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** The same hall with only a share of its audience in. */
export const thinned = (hall: HallSpec, share: number): HallSpec => ({
  ...hall,
  seats: hall.seats.map((s, i) =>
    s.state === "taken" && hash(i * 3.7 + 11) >= share ? { ...s, state: "free" } : s,
  ),
});

/** A hall from its stored layout. `crowd` fills that share of seats so an ambient hall has an audience. */
export function hallFromLayout(key: string, layout: ScreenLayout, crowd = 0): HallSpec {
  let y = 0;
  const seats: HallSeat[] = [];
  layout.rows.forEach((row, r) => {
    y += row.gapBefore ?? 0;
    for (const s of row.seats) {
      const party = Math.floor(s.col / 2) + r * 31;
      seats.push({
        id: `${row.label}${s.n}`,
        label: `${row.label}${s.n}`,
        x: s.col,
        y,
        category: s.category ?? row.category,
        state: s.blocked ? "blocked" : hash(party) < crowd ? "taken" : "free",
      });
    }
    y += 1;
  });
  return { key, columns: layout.columns, seats };
}
