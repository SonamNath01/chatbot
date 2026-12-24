import type { ScreenLayout } from "@/lib/types";

/** A dot print of a real screen layout: the curved screen on top, recliner rows warm on hover. */
export function HallPlan({ layout, className }: { layout: ScreenLayout; className?: string }) {
  const gap = 7;
  const w = layout.columns * gap + 8;
  let y = 22;
  const dots: React.ReactNode[] = [];
  layout.rows.forEach((row, r) => {
    y += (row.gapBefore ?? 0) * gap;
    for (const s of row.seats) {
      const cat = s.category ?? row.category;
      dots.push(
        <circle
          key={`${r}-${s.col}`}
          cx={4 + s.col * gap + 3}
          cy={y}
          r="2.1"
          style={{ "--r": r } as React.CSSProperties}
          className={cat === "recliner" ? "rec" : undefined}
        />,
      );
    }
    y += gap;
  });
  return (
    <svg
      viewBox={`0 0 ${w} ${Math.max(y, 0.62 * w)}`}
      aria-hidden
      style={{ maxWidth: w * 2 }}
      className={`plan mx-auto block h-auto w-full ${className ?? ""}`}
    >
      <path
        d={`M${w * 0.14} 8 Q ${w / 2} 2 ${w * 0.86} 8`}
        fill="none"
        stroke="var(--color-fg)"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.8"
      />
      {dots}
    </svg>
  );
}

/** A hall's seats at a fixed size per seat, so halls drawn side by side compare truthfully. */
export function HallShape({ layout, className }: { layout: ScreenLayout; className?: string }) {
  let y = 0;
  const d = layout.rows
    .map((row) => {
      y += row.gapBefore ?? 0;
      const line = row.seats.map((s) => `M${s.col + 0.5} ${y + 3}h0`).join("");
      y += 1;
      return line;
    })
    .join("");
  const w = layout.columns;
  const h = y + 3;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden
      style={{ width: `calc(${w} * var(--seat, 5px))`, height: `calc(${h} * var(--seat, 5px))` }}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
    >
      <path d={`M${w * 0.12} 0.9Q${w / 2} 0.200 ${w * 0.88} 0.9`} strokeWidth="0.5" />
      <path d={d} strokeWidth="0.72" opacity="0.62" />
    </svg>
  );
}
