"use client";
import { useHall } from "@/components/booking/use-hall";
import { hallFromLayout, Stage } from "@/components/world";

const HALL = hallFromLayout("signed-out", {
  version: 1,
  aisles: [],
  columns: 18,
  rows: [..."ABCDEFGHIJ"].map((label) => ({
    label,
    category: "classic",
    seats: Array.from({ length: 16 }, (_, i) => ({ n: i + 1, col: i + (i > 7 ? 2 : 0) })),
  })),
});

/** Signed out: an empty hall with its lights up, seen from a good seat. */
export function EmptySeat({ children }: { children: React.ReactNode }) {
  return (
    <Stage
      view="seat"
      seatId="G8"
      hall={HALL}
      lit={false}
      house={0.8}
      className="bk-hall mx-empty"
      data-hall={useHall()}
    >
      <div className="bk-wrap bk-split">{children}</div>
    </Stage>
  );
}
