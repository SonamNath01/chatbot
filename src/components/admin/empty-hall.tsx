"use client";
import { Stage, World, type HallSpec } from "@/components/world";

const HALL: HallSpec = {
  key: "staff",
  columns: 18,
  seats: Array.from({ length: 11 }, (_, y) =>
    Array.from({ length: 18 }, (_, x) => ({ x, y }))
      .filter((s) => s.x !== 4 && s.x !== 13)
      .map((s) => ({
        ...s,
        id: `${s.y}-${s.x}`,
        label: "",
        category: "classic" as const,
        state: "free" as const,
      })),
  ).flat(),
};

/** The hall before doors open, house lights up and nobody in: what staff see when they sign in. */
export function EmptyHall({ children }: { children: React.ReactNode }) {
  return (
    <>
      <World />
      <Stage
        view="opening"
        film="/admin/app-icon/512"
        hall={HALL}
        house={1}
        lit={false}
        frame={{ x: 0.3 }}
        phone={{ y: 0.24 }}
        className="relative z-[1] min-h-dvh"
      >
        {children}
      </Stage>
    </>
  );
}
