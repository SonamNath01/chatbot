import type { ScreenLayout } from "@/lib/types";

const STROKE: Record<string, string> = {
  classic: "#9C988F",
  prime: "#E2B65C",
  recliner: "#D88A7E",
  wheelchair: "#A6D3A0",
  companion: "#A6D3A0",
};

/** A tiny, faithful print of a screen's seat plan for lists and cards. */
export function LayoutThumb({ layout, className }: { layout: ScreenLayout; className?: string }) {
  let y = 0;
  const dots: { x: number; y: number; c: string; blocked: boolean }[] = [];
  for (const row of layout.rows) {
    y += row.gapBefore ?? 0;
    for (const s of row.seats)
      dots.push({ x: s.col, y, c: STROKE[s.category ?? row.category], blocked: !!s.blocked });
    y += 1;
  }
  const w = layout.columns * 4;
  const h = y * 4 + 10;
  return (
    <svg
      viewBox={`-2 -2 ${w + 4} ${h + 4}`}
      className={className}
      aria-hidden
      preserveAspectRatio="xMidYMid meet"
    >
      <path d={`M0 3 Q${w / 2} -1 ${w} 3`} fill="none" stroke="#FFF7E6" strokeWidth="0.8" />
      {dots.map((d, i) => (
        <rect
          key={i}
          x={d.x * 4 + 0.6}
          y={d.y * 4 + 9}
          width="2.8"
          height="2.8"
          rx="0.6"
          fill={d.blocked ? "none" : d.c}
          stroke={d.blocked ? "#2A2926" : "none"}
          strokeWidth="0.6"
        />
      ))}
    </svg>
  );
}
