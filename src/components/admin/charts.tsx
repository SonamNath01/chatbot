"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { numShort, rupeesShort } from "@/lib/admin/format";
import { cx } from "./ui";

const INK = "#D9D5CC";
const INK3 = "#8A8884";
const RULE = "rgba(244,241,234,0.09)";
const RULE_STRONG = "rgba(244,241,234,0.22)";
const EXIT = "#F3B65B";
const HOT = "#FF8F6E";
const PAPER3 = "#1C1B19";

function useWidth<T extends HTMLElement>(fallback = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return ([1, 1.2, 1.6, 2, 3, 4, 6, 8, 10].find((c) => n <= c) ?? 10) * p;
}

function Tip({ x, y, children, w }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 90), w - 90);
  return (
    <div
      role="status"
      className="bg-ink text-paper pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full px-3 py-2 font-mono text-[11px] leading-[1.5] whitespace-nowrap tabular-nums shadow-[var(--shadow-float)]"
      style={{ left, top: y - 10 }}
    >
      {children}
    </div>
  );
}

function SrTable({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: (string | number)[][];
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Daily takings: bars with the previous period as ghost ticks ---------- */

export interface DayPoint {
  day: string;
  label: string;
  short: string;
  value: number;
  prev: number | null;
  lines: string[];
}

export function TakingsChart({
  points,
  unit = "rupees",
  caption,
  height = 260,
}: {
  points: DayPoint[];
  unit?: "rupees" | "count";
  caption: string;
  height?: number;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const format = unit === "rupees" ? rupeesShort : numShort;
  const padL = 56;
  const padB = 28;
  const padT = 12;
  const innerW = w - padL;
  const innerH = height - padB - padT;
  const max = niceMax(Math.max(1, ...points.map((p) => Math.max(p.value, p.prev ?? 0))));
  const step = innerW / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(28, step * 0.62));
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const every = Math.ceil(points.length / Math.max(2, Math.floor(innerW / 64)));
  const peak = points.reduce((a, p, i) => (p.value > (points[a]?.value ?? -1) ? i : a), 0);

  return (
    <figure ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      <svg
        width={w}
        height={height}
        role="img"
        aria-label={caption}
        className="block overflow-visible select-none"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              x2={w}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? INK : RULE}
              strokeWidth={1}
              shapeRendering="crispEdges"
            />
            <text
              x={padL - 10}
              y={y(t)}
              dy="0.32em"
              textAnchor="end"
              className="fill-ink-3 font-mono text-[10px] tabular-nums"
            >
              {format(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const cx = padL + step * i + step / 2;
          const active = hover === i;
          return (
            <g key={p.day}>
              <rect
                x={cx - barW / 2}
                y={y(p.value)}
                width={barW}
                height={Math.max(0, y(0) - y(p.value))}
                fill={active || (hover == null && i === peak) ? EXIT : INK}
                className="transition-[fill] duration-150"
                shapeRendering="crispEdges"
              />
              {p.prev != null && (
                <line
                  x1={cx - barW / 2 - 2}
                  x2={cx + barW / 2 + 2}
                  y1={y(p.prev)}
                  y2={y(p.prev)}
                  stroke={INK3}
                  strokeWidth={1.5}
                  strokeDasharray="2 2"
                />
              )}
              {i % every === 0 && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-ink-3 font-mono text-[10px]"
                >
                  {p.short}
                </text>
              )}
              <rect
                x={padL + step * i}
                y={padT}
                width={step}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                tabIndex={-1}
              />
            </g>
          );
        })}
      </svg>
      {hover != null && points[hover] && (
        <Tip x={padL + step * hover + step / 2} y={y(points[hover].value)} w={w}>
          <span className="text-paper/60">{points[hover].label}</span>
          <br />
          {format(points[hover].value)}
          {points[hover].lines.map((l) => (
            <span key={l}>
              <br />
              <span className="text-paper/70">{l}</span>
            </span>
          ))}
        </Tip>
      )}
      <SrTable
        caption={caption}
        head={["Day", "Value", "Previous period"]}
        rows={points.map((p) => [p.label, format(p.value), p.prev == null ? "" : format(p.prev)])}
      />
    </figure>
  );
}

/* ---------- Sparkline ---------- */

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const w = 120;
  const h = 28;
  const max = Math.max(1, ...values);
  const pts = values.map(
    (v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`,
  );
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      aria-hidden
      className={className}
      preserveAspectRatio="none"
    >
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={INK}
        strokeWidth={1.25}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
      {values.length > 0 && (
        <circle
          cx={w}
          cy={h - 2 - (values[values.length - 1] / max) * (h - 4)}
          r={2.5}
          fill={EXIT}
        />
      )}
    </svg>
  );
}

/* ---------- Seat-row meter: occupancy drawn as a row of seats ---------- */

export function SeatMeter({
  rate,
  seats = 24,
  label,
}: {
  rate: number;
  seats?: number;
  label: string;
}) {
  const filled = Math.round(Math.min(1, Math.max(0, rate)) * seats);
  return (
    <svg
      viewBox={`0 0 ${seats * 9} 12`}
      className="block h-3 w-full max-w-[260px]"
      role="img"
      aria-label={label}
      preserveAspectRatio="xMinYMid meet"
    >
      {Array.from({ length: seats }, (_, i) => (
        <path
          key={i}
          d={`M${i * 9 + 0.75} 11.25V4.5a3.75 3.75 0 0 1 3.75-3.75h0a3.75 3.75 0 0 1 3.75 3.75v6.75z`}
          fill={i < filled ? (rate >= 0.8 ? EXIT : INK) : "none"}
          stroke={i < filled ? "none" : RULE_STRONG}
          strokeWidth={1}
        />
      ))}
    </svg>
  );
}

/* ---------- Heatmap: show start hour × weekday ---------- */

export interface HeatCell {
  dow: number;
  hour: number;
  rate: number;
  shows: number;
}

const STEPS = [PAPER3, "#2F2B26", "#4A4237", "#6F5F47", "#A7834F", EXIT];
const stepOf = (r: number) => Math.min(STEPS.length - 1, Math.floor(r * STEPS.length));

export function Heatmap({ cells, caption }: { cells: HeatCell[]; caption: string }) {
  const [ref, w] = useWidth<HTMLDivElement>(560);
  const [hover, setHover] = useState<HeatCell | null>(null);
  const days = [1, 2, 3, 4, 5, 6, 0];
  const dayLabel = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const hrs = cells.map((c) => c.hour);
  const lo = hrs.length ? Math.min(...hrs) : 9;
  const hi = hrs.length ? Math.max(...hrs) : 23;
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const padL = 40;
  const padT = 22;
  const gap = 3;
  const cw = (w - padL) / hours.length;
  const ch = Math.min(34, Math.max(20, cw * 0.7));
  const h = padT + days.length * ch;
  const at = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c]));
  const max = Math.max(0.0001, ...cells.map((c) => c.rate));

  return (
    <figure ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      <svg width={w} height={h} role="img" aria-label={caption} className="block select-none">
        {hours.map((hr, i) => (
          <text
            key={hr}
            x={padL + i * cw + cw / 2}
            y={12}
            textAnchor="middle"
            className={cx("fill-ink-3 font-mono text-[10px]", cw < 26 && i % 2 && "hidden")}
          >
            {String(hr % 24).padStart(2, "0")}
          </text>
        ))}
        {days.map((d, r) => (
          <g key={d}>
            <text
              x={0}
              y={padT + r * ch + ch / 2}
              dy="0.32em"
              className="fill-ink-3 text-[11.5px] font-medium"
            >
              {dayLabel[d]}
            </text>
            {hours.map((hr, i) => {
              const c = at.get(`${d}-${hr}`);
              const x = padL + i * cw;
              const y = padT + r * ch;
              if (!c)
                return (
                  <rect
                    key={hr}
                    x={x + gap / 2}
                    y={y + gap / 2}
                    width={cw - gap}
                    height={ch - gap}
                    fill="none"
                    stroke={RULE}
                    strokeDasharray="2 2"
                  />
                );
              const active = hover === c;
              return (
                <g key={hr} onMouseEnter={() => setHover(c)}>
                  <rect
                    x={x + gap / 2}
                    y={y + gap / 2}
                    width={cw - gap}
                    height={ch - gap}
                    fill={STEPS[stepOf(c.rate / max)]}
                    stroke={active ? INK : "none"}
                    strokeWidth={2}
                  />
                  {c.rate >= 0.8 && <circle cx={x + cw - 7} cy={y + 7} r={2.5} fill={HOT} />}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <div className="text-ink-3 mt-3 flex items-center gap-3 text-[11.5px] font-medium">
        <span>Emptier</span>
        <span className="flex">
          {STEPS.map((s) => (
            <span key={s} className="h-2.5 w-6" style={{ background: s }} />
          ))}
        </span>
        <span>Fuller</span>
        <span className="ml-auto flex items-center gap-1.5">
          <span className="bg-coral size-1.5 rounded-full" /> 80%+ sold
        </span>
      </div>
      {hover && (
        <Tip
          x={padL + (hours.indexOf(hover.hour) + 0.5) * cw}
          y={padT + days.indexOf(hover.dow) * ch}
          w={w}
        >
          <span className="text-paper/60">
            {dayLabel[hover.dow]} {String(hover.hour % 24).padStart(2, "0")}:00 starts
          </span>
          <br />
          {(hover.rate * 100).toFixed(1)}% sold · {hover.shows} shows
        </Tip>
      )}
      <SrTable
        caption={caption}
        head={["Day", "Hour", "Occupancy", "Shows"]}
        rows={cells.map((c) => [
          dayLabel[c.dow],
          `${c.hour}:00`,
          `${(c.rate * 100).toFixed(1)}%`,
          c.shows,
        ])}
      />
    </figure>
  );
}

/* ---------- Funnel: a projector beam that narrows step by step ---------- */

export function Funnel({
  steps,
  caption,
}: {
  steps: { label: string; count: number; ofFirst: number; ofPrev: number }[];
  caption: string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>(480);
  const barH = 30;
  const gapH = 26;
  const labelW = Math.min(150, w * 0.34);
  const avail = w - labelW;
  const h = steps.length * barH + (steps.length - 1) * gapH;
  return (
    <figure ref={ref}>
      <svg width={w} height={h} role="img" aria-label={caption} className="block">
        {steps.map((s, i) => {
          const y = i * (barH + gapH);
          const bw = Math.max(2, avail * s.ofFirst);
          const next = steps[i + 1];
          const nw = next ? Math.max(2, avail * next.ofFirst) : 0;
          const last = i === steps.length - 1;
          return (
            <g key={s.label}>
              <text x={0} y={y + barH / 2} dy="0.32em" className="fill-ink text-[13px]">
                {s.label}
              </text>
              <rect x={labelW} y={y} width={bw} height={barH} fill={last ? EXIT : INK} />
              <text
                x={labelW + bw + 8}
                y={y + barH / 2}
                dy="0.32em"
                className={cx(
                  "font-mono text-[11px] tabular-nums",
                  bw > avail - 70 ? "hidden" : "fill-ink-2",
                )}
              >
                {s.count.toLocaleString("en-IN")}
              </text>
              {bw > avail - 70 && (
                <text
                  x={labelW + bw - 8}
                  y={y + barH / 2}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-paper font-mono text-[11px] tabular-nums"
                >
                  {s.count.toLocaleString("en-IN")}
                </text>
              )}
              {next && (
                <>
                  <path
                    d={`M${labelW} ${y + barH}H${labelW + bw}L${labelW + nw} ${y + barH + gapH}H${labelW}Z`}
                    fill={PAPER3}
                  />
                  <text
                    x={labelW + Math.max(bw, nw) + 8}
                    y={y + barH + gapH / 2}
                    dy="0.32em"
                    className="fill-ink-3 font-mono text-[10px] tabular-nums"
                  >
                    ↓ {(next.ofPrev * 100).toFixed(0)}% continue
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <SrTable
        caption={caption}
        head={["Step", "Sessions", "Of first step", "Of previous step"]}
        rows={steps.map((s) => [
          s.label,
          s.count,
          `${(s.ofFirst * 100).toFixed(1)}%`,
          `${(s.ofPrev * 100).toFixed(1)}%`,
        ])}
      />
    </figure>
  );
}

/* ---------- Split bar: parts of a whole with direct labels ---------- */

const SPLIT_FILLS = [INK, "#A8A398", "#7A766E", "#55524C", "#3A3834"];
const HATCH = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='6'%3E%3Cpath d='M-1 7L7-1' stroke='%23F4F1EA' stroke-opacity='.25'/%3E%3C/svg%3E")`;

export function SplitBar({
  parts,
  caption,
  format,
}: {
  parts: { label: string; value: number }[];
  caption: string;
  format?: (v: number) => string;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const [hover, setHover] = useState<number | null>(null);
  return (
    <figure>
      <div
        className="flex h-9 w-full gap-[2px]"
        role="img"
        aria-label={caption}
        onMouseLeave={() => setHover(null)}
      >
        {parts.map((p, i) => (
          <div
            key={p.label}
            onMouseEnter={() => setHover(i)}
            className={cx(
              "relative h-full min-w-[3px] transition-opacity duration-150",
              hover != null && hover !== i && "opacity-40",
            )}
            style={{
              width: `${(p.value / total) * 100}%`,
              background: SPLIT_FILLS[i % SPLIT_FILLS.length],
              backgroundImage: i >= 3 ? HATCH : undefined,
            }}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {parts.map((p, i) => (
          <li
            key={p.label}
            className={cx(
              "flex items-baseline gap-2 text-[13px] transition-opacity",
              hover != null && hover !== i && "opacity-50",
            )}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span
              aria-hidden
              className="size-2.5 shrink-0 translate-y-[1px]"
              style={{ background: SPLIT_FILLS[i % SPLIT_FILLS.length] }}
            />
            <span className="truncate">{p.label}</span>
            <span className="text-ink-2 ml-auto font-mono text-[12px] tabular-nums">
              {((p.value / total) * 100).toFixed(0)}%
            </span>
            {format && <span className="sr-only">{format(p.value)}</span>}
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* ---------- Ranked bars (top films, questions) ---------- */

export function RankList({
  items,
  empty,
}: {
  items: {
    key: string;
    rank?: boolean;
    title: ReactNode;
    sub?: ReactNode;
    value: number;
    display: string;
    href?: string;
  }[];
  empty: string;
}) {
  if (!items.length) return <p className="text-ink-3 py-8 text-center text-[14px]">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ol className="flex flex-col">
      {items.map((it, i) => (
        <li
          key={it.key}
          className="group border-rule grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 border-t py-2.5 first:border-t-0"
        >
          <span
            className={cx(
              "font-display text-[22px] leading-none tabular-nums",
              i === 0 ? "text-exit" : "text-ink-3",
            )}
          >
            {String(i + 1).padStart(2, "0")}
          </span>
          <div className="min-w-0">
            <div className="truncate text-[14px]">{it.title}</div>
            <div className="bg-paper-3 mt-1.5 h-[3px]">
              <div
                className="bg-ink group-hover:bg-exit h-full transition-[width] duration-500 ease-[var(--ease-out)]"
                style={{ width: `${(it.value / max) * 100}%` }}
              />
            </div>
            {it.sub && <div className="text-ink-3 mt-1 truncate text-[12px]">{it.sub}</div>}
          </div>
          <span className="font-mono text-[13px] tabular-nums">{it.display}</span>
        </li>
      ))}
    </ol>
  );
}
