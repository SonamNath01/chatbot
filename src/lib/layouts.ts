import type { LayoutRow, ScreenLayout, SeatCategory } from "@/lib/types";

const ROW_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ".split("");

export interface LayoutSpec {
  /** Row blocks from the front (screen) to the back. */
  blocks: { rows: number; category: SeatCategory; seats?: number; pairs?: boolean; gapBefore?: number }[];
  /** Seat columns per row (before aisles). */
  seatsPerRow: number;
  /** Seat-column indices after which an aisle column is inserted, e.g. [3, 15]. */
  aislesAfter: number[];
  /** Number of wheelchair spaces (with one companion each) placed in the first row of the first block. */
  wheelchair?: number;
}

/** Builds a ScreenLayout from a compact spec. Narrower rows are centred. */
export function buildLayout(spec: LayoutSpec): ScreenLayout {
  const aisleCols: number[] = [];
  const colOf = (seatIndex: number) => seatIndex + spec.aislesAfter.filter((a) => seatIndex > a).length;
  spec.aislesAfter.forEach((a, i) => aisleCols.push(a + 1 + i));
  const columns = spec.seatsPerRow + spec.aislesAfter.length;
  const rows: LayoutRow[] = [];
  let letter = 0;

  spec.blocks.forEach((block, bi) => {
    for (let r = 0; r < block.rows; r++) {
      const count = block.seats ?? spec.seatsPerRow;
      const offset = Math.floor((spec.seatsPerRow - count) / 2);
      const label = ROW_LETTERS[letter++];
      const seats: LayoutRow["seats"] = [];
      for (let i = 0; i < count; i++) {
        const seatIndex = i + offset;
        seats.push({ n: count - i, col: colOf(seatIndex), ...(block.pairs ? { pair: `${label}${Math.floor(i / 2)}` } : {}) });
      }
      if (bi === 0 && r === 0 && spec.wheelchair) {
        for (let w = 0; w < spec.wheelchair; w++) {
          const wi = w * 2;
          const ci = wi + 1;
          if (seats[wi]) seats[wi].category = "wheelchair";
          if (seats[ci]) seats[ci].category = "companion";
        }
      }
      rows.push({ label, category: block.category, seats, ...(r === 0 && block.gapBefore ? { gapBefore: block.gapBefore } : {}) });
    }
  });
  return { version: 1, columns, rows, aisles: aisleCols, exits: [{ side: "left" }, { side: "right" }] };
}

export interface SeatRow {
  row: string;
  number: number;
  label: string;
  category: SeatCategory;
  x: number;
  y: number;
  pairId: string | null;
  blocked: boolean;
}

/** Flattens a layout into seat records with grid coordinates. */
export function seatsFromLayout(layout: ScreenLayout): SeatRow[] {
  const out: SeatRow[] = [];
  let y = 0;
  for (const row of layout.rows) {
    y += row.gapBefore ?? 0;
    for (const s of row.seats) {
      out.push({ row: row.label, number: s.n, label: `${row.label}${s.n}`, category: s.category ?? row.category, x: s.col, y, pairId: s.pair ?? null, blocked: !!s.blocked });
    }
    y += 1;
  }
  return out;
}

export const layoutCapacity = (layout: ScreenLayout) => layout.rows.reduce((n, r) => n + r.seats.filter((s) => !s.blocked).length, 0);
