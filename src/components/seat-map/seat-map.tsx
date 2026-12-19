"use client";
import { AnimatePresence, motion } from "motion/react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { strandedSingles } from "@/lib/booking/seat-rules";
import { formatINR } from "@/lib/money";
import type { SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { DEFAULT_LABELS, fill, type SeatMapLabels } from "./labels";
import { useSeatMap, type Ripple } from "./use-seat-map";

export interface SeatMapProps {
  showId: string;
  compact?: boolean;
  tone?: "house" | "paper";
  initialSelection?: string[];
  maxSeats?: number;
  onSelectionChange?: (
    seats: SeatMapSeat[],
    info: { stranded: string[]; map: SeatMapData },
  ) => void;
  onHeld?: (expiresAt: string | null) => void;
  labels?: Partial<SeatMapLabels>;
  locale?: string;
  className?: string;
  showBestAvailable?: boolean;
  liveToasts?: boolean;
}

const CAT_STROKE: Record<SeatCategory, string> = {
  classic: "var(--color-seat-classic)",
  prime: "var(--color-seat-prime)",
  recliner: "var(--color-seat-recliner)",
  wheelchair: "var(--color-go)",
  companion: "var(--color-go)",
};

interface Geo {
  C: number;
  S: number;
  gutter: number;
  top: number;
  width: number;
  height: number;
}

function geometry(map: SeatMapData, compact: boolean): Geo {
  const C = compact ? 20 : 26;
  const S = Math.round(C * 0.8);
  const gutter = C * 1.5;
  const top = compact ? C * 2.2 : C * 3.6;
  const maxY = map.seats.reduce((m, s) => Math.max(m, s.y), 0);
  return {
    C,
    S,
    gutter,
    top,
    width: map.screen.columns * C + gutter * 2,
    height: top + (maxY + 1) * C + C * 0.6,
  };
}

const pos = (s: SeatMapSeat, g: Geo) => ({
  x: g.gutter + s.x * g.C + (g.C - g.S) / 2,
  y: g.top + s.y * g.C + (g.C - g.S) / 2,
});

const SeatGlyph = memo(function SeatGlyph({
  seat,
  g,
  selected,
  focused,
  still,
  labels,
  onPick,
  onFocusSeat,
  onHover,
}: {
  seat: SeatMapSeat;
  g: Geo;
  selected: boolean;
  focused: boolean;
  still: boolean;
  labels: SeatMapLabels;
  onPick: (s: SeatMapSeat) => void;
  onFocusSeat: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const { x, y } = pos(seat, g);
  const S = g.S;
  const taken = seat.state === "booked";
  const held = seat.state === "held" && !selected;
  const blocked = seat.state === "blocked";
  const interactive = selected || seat.state === "available";
  const stroke = selected
    ? "var(--color-exit)"
    : held
      ? "var(--sm-held)"
      : CAT_STROKE[seat.category];
  const fillC = selected
    ? "var(--color-exit)"
    : taken
      ? "var(--sm-booked)"
      : blocked
        ? "transparent"
        : "var(--sm-seat)";
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        data-seat-id={seat.id}
        role="checkbox"
        aria-checked={selected}
        aria-disabled={!interactive || undefined}
        aria-label={fill(labels.seatAria, {
          row: seat.row,
          number: seat.number,
          category: labels.categories[seat.category],
          price: formatINR(seat.pricePaise),
          state: labels.seatStates[selected ? "selected" : seat.state],
        })}
        tabIndex={focused ? 0 : -1}
        onClick={() => onPick(seat)}
        onFocus={() => onFocusSeat(seat.id)}
        onMouseEnter={() => onHover(seat.id)}
        onMouseLeave={() => onHover(null)}
        className={cn(
          "[transform-origin:center] outline-none [transform-box:fill-box]",
          interactive && "cursor-pointer",
          interactive &&
            !still &&
            "transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] hover:-translate-y-[2px] hover:scale-[1.14]",
        )}
      >
        <motion.g
          key={selected ? "on" : "off"}
          initial={still ? false : { scaleY: selected ? 0.15 : 1 }}
          animate={{ scaleY: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 18 }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          <rect
            x={0.75}
            y={0.75}
            width={S - 1.5}
            height={S - 1.5}
            rx={S * 0.2}
            fill={fillC}
            stroke={blocked ? "var(--sm-booked)" : taken ? "none" : stroke}
            strokeWidth={1.5}
            strokeDasharray={held || seat.category === "companion" ? "2.5 2" : undefined}
            className="transition-[fill,stroke] duration-500"
          />
          <line
            x1={S * 0.22}
            x2={S * 0.78}
            y1={S - 3.5}
            y2={S - 3.5}
            stroke={selected ? "rgb(255 255 255 / .55)" : "var(--sm-back)"}
            strokeWidth={1.2}
          />
          {blocked && (
            <path d={`M3 ${S - 3}L${S - 3} 3`} stroke="var(--sm-booked)" strokeWidth={1.2} />
          )}
          {taken && (
            <path
              d={`M${S * 0.34} ${S * 0.34}L${S * 0.66} ${S * 0.66}M${S * 0.66} ${S * 0.34}L${S * 0.34} ${S * 0.66}`}
              stroke="var(--sm-x)"
              strokeWidth={1.3}
            />
          )}
          {seat.category === "wheelchair" && !taken && !selected && (
            <g
              transform={`translate(${S / 2 - 5} ${S / 2 - 6}) scale(0.5)`}
              fill="none"
              stroke="var(--color-go)"
              strokeWidth={2.2}
            >
              <circle cx="9" cy="3" r="2.2" fill="var(--color-go)" stroke="none" />
              <path d="M9 7v8h7l3 6M14 11H9" />
              <path d="M6 12a6 6 0 1 0 8.5 7" />
            </g>
          )}
          {selected && (
            <text
              x={S / 2}
              y={S / 2 + 3.5}
              textAnchor="middle"
              fontSize={S * 0.42}
              fill="#fff"
              fontFamily="var(--font-mono)"
              fontWeight={600}
            >
              {seat.number}
            </text>
          )}
        </motion.g>
        {focused && (
          <rect
            x={-3}
            y={-3}
            width={S + 6}
            height={S + 6}
            rx={S * 0.28}
            fill="none"
            stroke="var(--fg)"
            strokeWidth={1.6}
            className="opacity-0 [g:focus-visible>&]:opacity-100"
          />
        )}
      </g>
    </g>
  );
});

function RippleMark({ r, seat, g }: { r: Ripple; seat: SeatMapSeat; g: Geo }) {
  const { x, y } = pos(seat, g);
  const color =
    r.kind === "booked"
      ? "var(--color-exit)"
      : r.kind === "freed"
        ? "var(--color-go)"
        : "var(--sm-held)";
  return (
    <motion.circle
      cx={x + g.S / 2}
      cy={y + g.S / 2}
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      initial={{ r: g.S / 2, opacity: 0.9 }}
      animate={{ r: g.C * 1.4, opacity: 0 }}
      transition={{ duration: 1.1, ease: [0.2, 0.7, 0.1, 1] }}
      pointerEvents="none"
    />
  );
}

type View = { k: number; x: number; y: number };
type Box = { k: number; x: number; y: number };

export function SeatMap({
  showId,
  compact = false,
  tone,
  initialSelection,
  maxSeats = 10,
  onSelectionChange,
  onHeld,
  labels: labelsIn,
  className,
  showBestAvailable = true,
  liveToasts = true,
}: SeatMapProps) {
  const labels = useMemo(
    () => ({
      ...DEFAULT_LABELS,
      ...labelsIn,
      categories: { ...DEFAULT_LABELS.categories, ...labelsIn?.categories },
      seatStates: { ...DEFAULT_LABELS.seatStates, ...labelsIn?.seatStates },
    }),
    [labelsIn],
  );
  const { map, error, selected, expiresAt, ripples, busy, toggle, holdBest, reload } = useSeatMap(
    showId,
    { maxSeats, labels, initialSelection, liveToasts },
  );
  const still = useStillCut();
  const t = tone ?? (compact ? "paper" : "house");
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [focusPick, setFocusId] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [loupe, setLoupe] = useState<{ id: string; cx: number; cy: number } | null>(null);
  const [bestCount, setBestCount] = useState(2);
  const [bestCat, setBestCat] = useState<SeatCategory | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const g = useMemo(() => (map ? geometry(map, compact) : null), [map, compact]);
  const byId = useMemo(() => new Map(map?.seats.map((s) => [s.id, s]) ?? []), [map]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const selectedSeats = useMemo(
    () => selected.map((id) => byId.get(id)).filter(Boolean) as SeatMapSeat[],
    [selected, byId],
  );
  const stranded = useMemo(() => (map ? strandedSingles(map, selected) : []), [map, selected]);

  useEffect(() => {
    if (map) onSelectionChange?.(selectedSeats, { stranded, map });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSeats, stranded, map]);
  useEffect(() => {
    onHeld?.(expiresAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);

  const defaultFocus = useMemo(() => {
    if (!map) return null;
    const d = (s: SeatMapSeat) => Math.abs(s.x - map.screen.columns / 2) + Math.abs(s.y - 4);
    const centre = map.seats.filter((s) => s.state === "available").sort((a, b) => d(a) - d(b))[0];
    return centre?.id ?? map.seats[0]?.id ?? null;
  }, [map]);
  const focusId = focusPick && byId.has(focusPick) ? focusPick : defaultFocus;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !g) return;
    const measure = () => {
      const w = svg.clientWidth;
      const h = svg.clientHeight;
      const k = Math.min(w / g.width, h / g.height);
      setBox({ k, x: (w - g.width * k) / 2, y: (h - g.height * k) / 2 });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, [g]);

  const clampView = useCallback(
    (v: View): View => {
      if (!g) return v;
      const k = Math.min(4, Math.max(1, v.k));
      const minX = g.width - g.width * k;
      const minY = g.height - g.height * k;
      return { k, x: Math.min(0, Math.max(minX, v.x)), y: Math.min(0, Math.max(minY, v.y)) };
    },
    [g],
  );

  const zoomAt = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      if (!g) return;
      setView((v) => {
        const k = Math.min(4, Math.max(1, v.k * factor));
        const px = cx ?? g.width / 2;
        const py = cy ?? g.height / 2;
        const nx = px - ((px - v.x) / v.k) * k;
        const ny = py - ((py - v.y) / v.k) * k;
        return clampView({ k, x: nx, y: ny });
      });
    },
    [g, clampView],
  );

  const toSvg = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg || !g) return { x: 0, y: 0 };
      const r = svg.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / r.width) * g.width,
        y: ((clientY - r.top) / r.height) * g.height,
      };
    },
    [g],
  );

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastTouchPick = useRef(0);
  const gesture = useRef<{
    startDist: number;
    startView: View;
    startMid: { x: number; y: number };
    moved: boolean;
    panStart?: { x: number; y: number; view: View };
  } | null>(null);

  const seatAtClient = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest("[data-seat-id]") as SVGGElement | null;
    return el ? (byId.get(el.dataset.seatId!) ?? null) : null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setPanning(true);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const pts = [...pointers.current.values()];
    if (pts.length === 2) {
      setLoupe(null);
      const [a, b] = pts;
      gesture.current = {
        startDist: Math.hypot(a.x - b.x, a.y - b.y),
        startView: view,
        startMid: toSvg((a.x + b.x) / 2, (a.y + b.y) / 2),
        moved: true,
      };
    } else {
      gesture.current = {
        startDist: 0,
        startView: view,
        startMid: { x: 0, y: 0 },
        moved: false,
        panStart: { x: e.clientX, y: e.clientY, view },
      };
      if (e.pointerType === "touch") {
        const s = seatAtClient(e.clientX, e.clientY);
        const wr = wrapRef.current?.getBoundingClientRect();
        if (s && wr) setLoupe({ id: s.id, cx: e.clientX - wr.left, cy: e.clientY - wr.top });
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = gesture.current;
    if (!gs || !g) return;
    const pts = [...pointers.current.values()];
    if (pts.length >= 2 && gs.startDist) {
      const [a, b] = pts;
      const k = Math.min(
        4,
        Math.max(1, gs.startView.k * (Math.hypot(a.x - b.x, a.y - b.y) / gs.startDist)),
      );
      const m = gs.startMid;
      setView(
        clampView({
          k,
          x: m.x - ((m.x - gs.startView.x) / gs.startView.k) * k,
          y: m.y - ((m.y - gs.startView.y) / gs.startView.k) * k,
        }),
      );
      return;
    }
    if (gs.panStart) {
      const dx = e.clientX - gs.panStart.x;
      const dy = e.clientY - gs.panStart.y;
      if (!gs.moved && Math.hypot(dx, dy) > 8) {
        gs.moved = true;
        if (gs.startView.k > 1) setLoupe(null);
      }
      if (gs.moved && gs.startView.k > 1) {
        const r = svgRef.current!.getBoundingClientRect();
        const sx = g.width / r.width;
        setView(
          clampView({
            k: gs.panStart.view.k,
            x: gs.panStart.view.x + dx * sx,
            y: gs.panStart.view.y + dy * sx,
          }),
        );
      } else if (e.pointerType === "touch") {
        const s = seatAtClient(e.clientX, e.clientY);
        const wr = wrapRef.current?.getBoundingClientRect();
        if (s && wr) setLoupe({ id: s.id, cx: e.clientX - wr.left, cy: e.clientY - wr.top });
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const gs = gesture.current;
    const wasTouch = e.pointerType === "touch";
    pointers.current.delete(e.pointerId);
    if (wasTouch && gs && !gs.startDist && (!gs.moved || gs.startView.k === 1)) {
      const s = loupe ? byId.get(loupe.id) : seatAtClient(e.clientX, e.clientY);
      if (s) {
        lastTouchPick.current = Date.now();
        setFocusId(s.id);
        toggle(s);
      }
    }
    if (pointers.current.size === 0) {
      setPanning(false);
      gesture.current = null;
      setLoupe(null);
    }
  };

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const p = toSvg(e.clientX, e.clientY);
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [toSvg, zoomAt, g]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!map || !focusId) return;
    const cur = byId.get(focusId);
    if (!cur) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      toggle(cur);
      return;
    }
    if (e.key === "+" || e.key === "=") return zoomAt(1.25);
    if (e.key === "-") return zoomAt(0.8);
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const d = dirs[e.key];
    if (!d) return;
    e.preventDefault();
    let next: SeatMapSeat | undefined;
    if (d[1] === 0) {
      next = map.seats
        .filter((s) => s.y === cur.y && Math.sign(s.x - cur.x) === d[0])
        .sort((a, b) => Math.abs(a.x - cur.x) - Math.abs(b.x - cur.x))[0];
    } else {
      const ys = [...new Set(map.seats.map((s) => s.y))].sort((a, b) => a - b);
      const ny = ys[ys.indexOf(cur.y) + d[1]];
      if (ny != null)
        next = map.seats
          .filter((s) => s.y === ny)
          .sort((a, b) => Math.abs(a.x - cur.x) - Math.abs(b.x - cur.x))[0];
    }
    if (next) {
      setFocusId(next.id);
      requestAnimationFrame(() =>
        (
          svgRef.current?.querySelector(`[data-seat-id="${next!.id}"]`) as SVGGElement | null
        )?.focus(),
      );
    }
  };

  const tipSeat = hoverId ? byId.get(hoverId) : null;
  const visible = useMemo(() => {
    if (!map || !g) return [];
    if (map.seats.length < 300 || view.k < 1.3) return map.seats;
    const x0 = -view.x / view.k - g.C * 2;
    const y0 = -view.y / view.k - g.C * 2;
    const x1 = x0 + g.width / view.k + g.C * 4;
    const y1 = y0 + g.height / view.k + g.C * 4;
    return map.seats.filter((s) => {
      const p = pos(s, g);
      return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    });
  }, [map, g, view]);

  const toneVars =
    t === "house"
      ? ({
          "--sm-seat": "var(--color-house-2)",
          "--sm-booked": "var(--color-house-3)",
          "--sm-held": "var(--color-house-ink-3)",
          "--sm-x": "#4a4844",
          "--sm-back": "rgb(242 239 233 / .18)",
          "--sm-label": "var(--color-house-ink-3)",
        } as React.CSSProperties)
      : ({
          "--sm-seat": "#fff",
          "--sm-booked": "var(--color-paper-3)",
          "--sm-held": "var(--color-ink-3)",
          "--sm-x": "#a9a69f",
          "--sm-back": "rgb(17 17 16 / .14)",
          "--sm-label": "var(--color-ink-3)",
        } as React.CSSProperties);

  if (error)
    return (
      <div
        className={cn("flex flex-col items-center gap-3 py-12 text-center", className)}
        style={toneVars}
      >
        <p>{labels.error}</p>
        <Button variant="outline" size="sm" onClick={() => reload()}>
          {labels.retry}
        </Button>
      </div>
    );

  if (!map || !g)
    return (
      <div
        className={cn("flex flex-col items-center gap-4", compact ? "py-4" : "py-10", className)}
        aria-busy="true"
        aria-label={labels.loading}
      >
        <Skeleton className={cn("h-3 rounded-full", compact ? "w-2/3" : "w-3/5")} />
        <div
          className={cn(
            "grid w-full gap-1.5",
            compact
              ? "max-w-[320px] grid-cols-[repeat(12,1fr)]"
              : "max-w-[640px] grid-cols-[repeat(18,1fr)]",
          )}
        >
          {Array.from({ length: compact ? 72 : 180 }, (_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      </div>
    );

  const screenW = g.width - g.gutter * 2;
  const loupeSeat = loupe ? byId.get(loupe.id) : null;
  const rowLabels = map.rows;

  return (
    <div className={cn("relative select-none", className)} style={toneVars}>
      <div ref={wrapRef} className="relative overflow-hidden" onKeyDown={onKeyDown}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${g.width} ${g.height}`}
          role="group"
          aria-label={`${labels.seatMapLabel}, ${map.screen.name}`}
          className="block h-auto w-full touch-none"
          style={{ maxHeight: compact ? 360 : "min(72vh, 860px)" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <g
            transform={`translate(${view.x} ${view.y}) scale(${view.k})`}
            style={{
              transition: panning
                ? "none"
                : still
                  ? "none"
                  : "transform 220ms cubic-bezier(.2,.7,.1,1)",
            }}
          >
            <g aria-hidden>
              {t === "house" && (
                <motion.path
                  initial={still ? false : { opacity: 0 }}
                  animate={{ opacity: 0.045 }}
                  transition={{ delay: 0.7, duration: 1.2, ease: [0.65, 0, 0.35, 1] }}
                  d={`M${g.gutter + screenW * 0.1} ${g.C * 1.1} L${g.gutter + screenW * 0.9} ${g.C * 1.1} L${g.width - 4} ${g.height} L4 ${g.height} Z`}
                  fill="var(--color-screen-light)"
                />
              )}
              <motion.path
                initial={still ? false : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.9, ease: [0.65, 0, 0.35, 1] }}
                d={`M${g.gutter + screenW * 0.08} ${g.C * 1.25} Q${g.width / 2} ${g.C * 0.35} ${g.gutter + screenW * 0.92} ${g.C * 1.25}`}
                fill="none"
                stroke={t === "house" ? "var(--color-screen-light)" : "var(--color-ink)"}
                strokeWidth={compact ? 2.5 : 3.5}
                strokeLinecap="round"
              />
              <text
                x={g.width / 2}
                y={g.C * 1.25 + (compact ? 14 : 20)}
                textAnchor="middle"
                fontSize={compact ? 8.5 : 10}
                letterSpacing={/^[\x20-\x7e]*$/.test(labels.screen) ? "0.18em" : 0}
                fill="var(--sm-label)"
                fontFamily="var(--font-mono)"
              >
                {labels.screen.toUpperCase()}
              </text>
              {rowLabels.map((r) => (
                <g
                  key={r.label}
                  fontFamily="var(--font-mono)"
                  fontSize={compact ? 8 : 10}
                  fill="var(--sm-label)"
                >
                  <text
                    x={g.gutter * 0.45}
                    y={g.top + r.y * g.C + g.C / 2 + 3.5}
                    textAnchor="middle"
                  >
                    {r.label}
                  </text>
                  <text
                    x={g.width - g.gutter * 0.45}
                    y={g.top + r.y * g.C + g.C / 2 + 3.5}
                    textAnchor="middle"
                  >
                    {r.label}
                  </text>
                </g>
              ))}
            </g>
            {visible.map((s) => (
              <SeatGlyph
                key={s.id}
                seat={s}
                g={g}
                selected={selectedSet.has(s.id)}
                focused={focusId === s.id}
                still={still}
                labels={labels}
                onPick={(x) => {
                  if (Date.now() - lastTouchPick.current < 700) return;
                  setFocusId(x.id);
                  toggle(x);
                }}
                onFocusSeat={setFocusId}
                onHover={setHoverId}
              />
            ))}
            <AnimatePresence>
              {ripples.map((r) =>
                byId.get(r.seatId) ? (
                  <RippleMark key={r.key} r={r} seat={byId.get(r.seatId)!} g={g} />
                ) : null,
              )}
            </AnimatePresence>
          </g>
        </svg>

        {tipSeat &&
          box &&
          !loupe &&
          (tipSeat.state === "available" || selectedSet.has(tipSeat.id)) && (
            <SeatTip
              seat={tipSeat}
              g={g}
              view={view}
              box={box}
              labels={labels}
              selected={selectedSet.has(tipSeat.id)}
            />
          )}

        {loupe && loupeSeat && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10"
            style={{ left: loupe.cx - 64, top: Math.max(4, loupe.cy - 150) }}
          >
            <div className="shadow-float size-32 overflow-hidden rounded-full bg-[var(--bg)] ring-2 ring-[var(--fg)]">
              <svg
                viewBox={`${pos(loupeSeat, g).x + g.S / 2 - g.C * 2.2} ${pos(loupeSeat, g).y + g.S / 2 - g.C * 2.2} ${g.C * 4.4} ${g.C * 4.4}`}
                className="size-full"
                style={toneVars}
              >
                {map.seats
                  .filter(
                    (s) => Math.abs(s.x - loupeSeat.x) <= 3 && Math.abs(s.y - loupeSeat.y) <= 3,
                  )
                  .map((s) => (
                    <SeatGlyph
                      key={s.id}
                      seat={s}
                      g={g}
                      selected={selectedSet.has(s.id)}
                      focused={s.id === loupeSeat.id}
                      still
                      labels={labels}
                      onPick={() => {}}
                      onFocusSeat={() => {}}
                      onHover={() => {}}
                    />
                  ))}
              </svg>
            </div>
            <div className="mt-1.5 text-center font-mono text-xs">
              <span className="bg-[var(--fg)] px-1.5 py-0.5 text-[var(--bg)]">
                {loupeSeat.label} · {formatINR(loupeSeat.pricePaise)}
              </span>
            </div>
          </div>
        )}

        <div
          className={cn(
            "absolute flex flex-col gap-1",
            compact ? "top-1 right-1" : "top-2 right-2",
          )}
        >
          {[
            { l: labels.zoomIn, f: 1.35, d: "M8 3v10M3 8h10" },
            { l: labels.zoomOut, f: 1 / 1.35, d: "M3 8h10" },
          ].map((b) => (
            <button
              key={b.l}
              type="button"
              aria-label={b.l}
              onClick={() => zoomAt(b.f)}
              className="grid size-8 place-items-center rounded-xs border border-[var(--line)] bg-[var(--bg)]/90 text-[var(--fg)] hover:border-[var(--fg)]"
            >
              <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
                <path d={b.d} stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          ))}
          {view.k > 1 && (
            <button
              type="button"
              aria-label={labels.resetView}
              onClick={() => setView({ k: 1, x: 0, y: 0 })}
              className="grid size-8 place-items-center rounded-xs border border-[var(--line)] bg-[var(--bg)]/90 font-mono text-[10px]"
            >
              1×
            </button>
          )}
        </div>
      </div>

      <div
        className={cn(
          "mt-3 flex flex-wrap items-center gap-x-5 gap-y-2",
          compact ? "text-xs" : "text-sm",
        )}
      >
        {map.categories
          .filter((c) => c.category !== "companion")
          .map((c) => (
            <span key={c.category} className="inline-flex items-center gap-2">
              <span
                aria-hidden
                className="size-3 rounded-[3px] border-[1.5px]"
                style={{ borderColor: CAT_STROKE[c.category], background: "var(--sm-seat)" }}
              />
              <span>{labels.categories[c.category]}</span>
              <span className="tabular font-mono text-[var(--fg-3)]">
                {formatINR(c.pricePaise)}
              </span>
            </span>
          ))}
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="bg-exit size-3 rounded-[3px]" />
          {labels.legendSelected}
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="size-3 rounded-[3px]"
            style={{ background: "var(--sm-booked)" }}
          />
          {labels.legendTaken}
        </span>
      </div>

      <AnimatePresence>
        {stranded.length > 0 && (
          <motion.p
            role="status"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className={cn(
              "border-caution text-caution mt-3 border-l-2 pl-3",
              compact ? "text-xs" : "text-sm",
              t === "house" && "text-[#E8B04B]",
            )}
          >
            {fill(labels.strandedWarning, { seats: stranded.join(", ") })}
          </motion.p>
        )}
      </AnimatePresence>

      {showBestAvailable && (
        <div
          className={cn(
            "mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-4",
            compact && "gap-2 pt-3",
          )}
        >
          <span className="micro text-[var(--fg-3)]">{labels.bestAvailable}</span>
          <Stepper
            value={bestCount}
            onChange={setBestCount}
            min={1}
            max={maxSeats}
            label={labels.seatsFor}
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              undefined,
              ...map.categories
                .filter((c) => c.category !== "wheelchair" && c.category !== "companion")
                .map((c) => c.category),
            ].map((c) => (
              <button
                key={c ?? "any"}
                type="button"
                aria-pressed={bestCat === c}
                onClick={() => setBestCat(c)}
                className={cn(
                  "h-8 rounded-xs border px-2.5 text-xs",
                  bestCat === c
                    ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]"
                    : "border-[var(--line)] hover:border-[var(--fg)]",
                )}
              >
                {c ? labels.categories[c] : labels.anyCategory}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            state={busy ? "loading" : "idle"}
            onClick={() => holdBest(bestCount, bestCat)}
          >
            {labels.bestAvailable}
          </Button>
        </div>
      )}
    </div>
  );
}

function SeatTip({
  seat,
  g,
  view,
  box,
  labels,
  selected,
}: {
  seat: SeatMapSeat;
  g: Geo;
  view: View;
  box: Box | null;
  labels: SeatMapLabels;
  selected: boolean;
}) {
  if (!box) return null;
  const p = pos(seat, g);
  const left = box.x + (view.x + (p.x + g.S / 2) * view.k) * box.k;
  const top = box.y + (view.y + p.y * view.k) * box.k;
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full pb-2"
      style={{ left, top }}
    >
      <div
        className={cn(
          "shadow-lift px-2 py-1 font-mono text-[11px] whitespace-nowrap",
          selected ? "bg-exit text-white" : "bg-[var(--fg)] text-[var(--bg)]",
        )}
      >
        {seat.label} · {labels.categories[seat.category]} · {formatINR(seat.pricePaise)}
      </div>
    </div>
  );
}
