import { cn } from "@/components/ui/cn";

const OUTLINE: [number, number][] = [
  [68.75, 23.83],
  [68.7, 24.05],
  [69.3, 24.3],
  [70.0, 24.32],
  [70.6, 24.42],
  [71.1, 24.62],
  [71.9, 24.55],
  [72.6, 24.5],
  [72.95, 24.3],
  [73.4, 23.95],
  [73.7, 23.5],
  [74.3, 23.3],
  [74.15, 22.8],
  [74.0, 22.3],
  [73.8, 21.9],
  [74.1, 21.5],
  [73.9, 21.1],
  [73.6, 20.8],
  [73.5, 20.4],
  [72.95, 20.15],
  [72.75, 20.2],
  [72.88, 20.6],
  [72.9, 20.95],
  [72.83, 21.17],
  [72.63, 21.12],
  [72.55, 21.7],
  [72.75, 22.05],
  [72.62, 22.32],
  [72.35, 22.3],
  [72.15, 21.77],
  [72.2, 21.4],
  [71.75, 21.08],
  [70.98, 20.71],
  [70.37, 20.9],
  [69.6, 21.64],
  [68.97, 22.24],
  [69.07, 22.47],
  [69.6, 22.42],
  [70.05, 22.47],
  [70.4, 22.8],
  [70.9, 22.98],
  [70.6, 23.05],
  [70.22, 23.03],
  [69.72, 22.84],
  [69.35, 22.83],
  [68.72, 23.21],
];
const LNG0 = 68.4;
const LAT0 = 24.9;
const K = Math.cos((22.5 * Math.PI) / 180);
export const project = (lng: number, lat: number) =>
  [((lng - LNG0) * K * 100).toFixed(1), ((LAT0 - lat) * 100).toFixed(1)].map(Number) as [
    number,
    number,
  ];
const PATH = `M${OUTLINE.map(([lng, lat]) => project(lng, lat).join(" ")).join("L")}Z`;

export const directionsUrl = (lat: string | number, lng: string | number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export interface MapPin {
  slug: string;
  label: string;
  code: string;
  lat: number;
  lng: number;
}

/** An original, stylised map of Gujarat with the cinemas pinned. Pure SVG, usable from server or client. */
export function GujaratMap({
  pins,
  active,
  label,
  regions,
  className,
  onPin,
}: {
  pins: MapPin[];
  active?: string | null;
  label: string;
  regions: string[];
  className?: string;
  onPin?: (slug: string | null) => void;
}) {
  return (
    <svg
      viewBox="0 0 560 500"
      role="img"
      aria-label={label}
      className={cn("h-auto w-full", className)}
    >
      <g className="text-rule" stroke="currentColor" strokeWidth="0.6" strokeDasharray="1 5">
        {[21, 22, 23, 24].map((lat) => (
          <line key={lat} x1="0" x2="560" y1={project(LNG0, lat)[1]} y2={project(LNG0, lat)[1]} />
        ))}
        {[69, 70, 71, 72, 73, 74].map((lng) => (
          <line key={lng} y1="0" y2="500" x1={project(lng, LAT0)[0]} x2={project(lng, LAT0)[0]} />
        ))}
      </g>
      <g className="fill-ink-3 font-mono text-[9px] tracking-[0.08em]">
        {[21, 22, 23, 24].map((lat) => (
          <text key={lat} x="4" y={project(LNG0, lat)[1] - 4}>
            {lat}°N
          </text>
        ))}
        {[70, 72, 74].map((lng) => (
          <text key={lng} x={project(lng, LAT0)[0] + 4} y="494">
            {lng}°E
          </text>
        ))}
      </g>
      <path d={PATH} className="fill-paper-2 stroke-ink" strokeWidth="1.1" strokeLinejoin="round" />
      <text
        x={project(69.2, 23.75)[0]}
        y={project(69.2, 23.75)[1]}
        className="fill-ink-3 font-mono text-[9px] tracking-[0.2em] uppercase"
      >
        {regions[0]}
      </text>
      <text
        x={project(70.2, 21.7)[0]}
        y={project(70.2, 21.7)[1]}
        className="fill-ink-3 font-mono text-[9px] tracking-[0.2em] uppercase"
      >
        {regions[1]}
      </text>
      <text
        x={project(71.4, 20.5)[0]}
        y={project(71.4, 20.5)[1]}
        className="fill-ink-3 font-display text-[13px] italic"
      >
        {regions[2]}
      </text>
      {pins.map((p) => {
        const [x, y] = project(p.lng, p.lat);
        const on = active === p.slug;
        return (
          <g
            key={p.slug}
            transform={`translate(${x} ${y})`}
            onPointerEnter={onPin ? () => onPin(p.slug) : undefined}
            onPointerLeave={onPin ? () => onPin(null) : undefined}
            className="transition-opacity"
          >
            <circle r={on ? 16 : 0} className="fill-exit/10 transition-all duration-300" />
            <rect
              x="-4.5"
              y="-4.5"
              width="9"
              height="9"
              className={cn("transition-colors", on ? "fill-exit" : "fill-ink")}
            />
            <text
              x="10"
              y="-6"
              className={cn(
                "font-mono text-[10px] tracking-[0.1em]",
                on ? "fill-exit" : "fill-ink-3",
              )}
            >
              {p.code}
            </text>
            <text x="10" y="8" className="fill-ink font-sans text-[13px] font-medium">
              {p.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
