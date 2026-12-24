"use client";
import Image from "next/image";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { seatHints, strandedSingles } from "@/lib/booking/seat-rules";
import { formatINR } from "@/lib/money";
import type { SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import { Counter } from "@/components/booking/counter";
import { cn } from "@/components/ui/cn";
import { toast } from "@/components/ui/toast";
import { highlightSeat, world } from "@/components/world";
import { DEFAULT_LABELS, fill, type SeatMapLabels } from "./labels";
import { useSeatMap, type Ripple } from "./use-seat-map";
import { ViewFromSeat } from "./view-from-seat";

export interface SeatMapProps {
  showId: string;
  initialSelection?: string[];
  maxSeats?: number;
  onSelectionChange?: (
    seats: SeatMapSeat[],
    info: {
      stranded: string[];
      map: SeatMapData;
      toggle: (seat: SeatMapSeat) => Promise<void>;
    },
  ) => void;
  onHeld?: (expiresAt: string | null) => void;
  labels?: Partial<SeatMapLabels>;
  backdrop?: string | null;
  lead?: React.ReactNode;
  className?: string;
  showBestAvailable?: boolean;
  liveToasts?: boolean;
  /** Enter on the map with seats picked: continue to the next step. */
  onSubmit?: () => void;
  /** The 3D hall is live: its seats hover and pick, and a seat can be sat in. */
  onSit?: ((seat: SeatMapSeat) => void) | null;
}

const SEAT = 26;
const CELL = 31;
const MAX = 1.6;
const NEAR = 0.72;

type Pair = "l" | "r" | null;
type Line =
  | { kind: "zone"; key: string; category: SeatCategory; pricePaise: number }
  | { kind: "gap"; key: string; size: number }
  | { kind: "row"; key: string; label: string; seats: { seat: SeatMapSeat; pair: Pair }[] };

const MAIN = (c: SeatCategory) => c !== "wheelchair" && c !== "companion";

function lines(map: SeatMapData): Line[] {
  const byRow = new Map<string, SeatMapSeat[]>();
  for (const s of map.seats) (byRow.get(s.row) ?? byRow.set(s.row, []).get(s.row)!).push(s);
  const out: Line[] = [];
  let prevCat: SeatCategory | null = null;
  let prevY: number | null = null;
  for (const r of [...map.rows].sort((a, b) => a.y - b.y)) {
    const seats = (byRow.get(r.label) ?? []).sort((a, b) => a.x - b.x);
    const count = new Map<SeatCategory, number>();
    for (const s of seats)
      if (MAIN(s.category)) count.set(s.category, (count.get(s.category) ?? 0) + 1);
    const cat = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? seats[0]?.category ?? "classic";
    if (cat !== prevCat)
      out.push({
        kind: "zone",
        key: `z${r.label}`,
        category: cat,
        pricePaise: map.categories.find((c) => c.category === cat)?.pricePaise ?? 0,
      });
    else if (prevY != null && r.y - prevY > 1)
      out.push({ kind: "gap", key: `g${r.label}`, size: r.y - prevY - 1 });
    prevCat = cat;
    prevY = r.y;
    out.push({
      kind: "row",
      key: r.label,
      label: r.label,
      seats: seats.map((s, i) => {
        const next = seats[i + 1];
        const prev = seats[i - 1];
        const pair: Pair =
          s.pairId && next?.pairId === s.pairId && next.x === s.x + 1
            ? "r"
            : s.pairId && prev?.pairId === s.pairId && prev.x === s.x - 1
              ? "l"
              : null;
        return { seat: s, pair };
      }),
    });
  }
  return out;
}

const Wheel = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <circle cx="12" cy="4.5" r="1.5" />
    <path d="M10 8v6h5l2.5 5M10 11h5" />
    <path d="M8 12.2a5 5 0 1 0 6.6 6.3" />
  </svg>
);

const Seat = memo(function Seat({
  seat,
  pair,
  selected,
  focused,
  gone,
  dim,
  labels,
}: {
  seat: SeatMapSeat;
  pair: Pair;
  selected: boolean;
  focused: boolean;
  gone: boolean;
  dim: boolean;
  labels: SeatMapLabels;
}) {
  const free = seat.state === "available";
  const wheel = seat.category === "wheelchair";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      aria-disabled={!(selected || free) || undefined}
      data-seat-id={seat.id}
      data-free={free && !selected ? "" : undefined}
      tabIndex={focused ? 0 : -1}
      aria-label={fill(labels.seatAria, {
        row: seat.row,
        number: seat.number,
        category: labels.categories[seat.category],
        price: formatINR(seat.pricePaise),
        state: labels.seatStates[selected ? "selected" : seat.state],
      })}
      className={cn(
        "bk-seat",
        seat.category === "recliner" && "bk-rec",
        pair === "r" && "bk-pair-r",
        pair === "l" && "bk-pair-l",
        wheel && "bk-wheel",
        seat.category === "companion" && "bk-comp",
        pair && seat.category !== "recliner" && "bk-couple",
        dim && !selected && "bk-dim",
        !selected && seat.state === "held" && "bk-held",
        seat.state === "blocked" && "bk-blocked",
        gone && "bk-gone",
      )}
      style={{ left: seat.x * CELL, width: pair === "r" ? CELL : SEAT }}
    >
      {wheel && !selected ? <Wheel /> : seat.number}
    </button>
  );
});

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d={d} strokeLinecap="round" />
  </svg>
);

export function SeatMap({
  showId,
  initialSelection,
  maxSeats = 10,
  onSelectionChange,
  onHeld,
  labels: labelsIn,
  backdrop,
  lead,
  className,
  showBestAvailable = true,
  liveToasts = true,
  onSubmit,
  onSit,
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
  const { map, error, selected, expiresAt, ripples, busy, toggle, holdBest, clear, reload } =
    useSeatMap(showId, { maxSeats, labels, initialSelection, liveToasts });
  const [focusPick, setFocusId] = useState<string | null>(null);
  const [bestCount, setBestCount] = useState(2);
  const [bestCat, setBestCat] = useState<SeatCategory | undefined>(undefined);
  const [edge, setEdge] = useState<"min" | "max" | null>("min");
  const [near, setNear] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [viewSeat, setViewSeat] = useState<SeatMapSeat | null>(null);
  const [mini, setMini] = useState<{ left: number; width: number } | null>(null);
  const vpRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const scale = useRef(1);
  const dims = useRef({ W: 0, H: 0 });

  const byId = useMemo(() => new Map(map?.seats.map((s) => [s.id, s]) ?? []), [map]);
  const plan = useMemo(() => (map ? lines(map) : []), [map]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const selectedSeats = useMemo(
    () => selected.map((id) => byId.get(id)).filter(Boolean) as SeatMapSeat[],
    [selected, byId],
  );
  const stranded = useMemo(() => (map ? strandedSingles(map, selected) : []), [map, selected]);
  const gone = useMemo(
    () => new Set(ripples.filter((r) => r.kind === "booked").map((r) => r.seatId)),
    [ripples],
  );
  const ringsByRow = useMemo(() => {
    const m = new Map<string, (Ripple & { x: number })[]>();
    for (const r of ripples) {
      const s = byId.get(r.seatId);
      if (s) (m.get(s.row) ?? m.set(s.row, []).get(s.row)!).push({ ...r, x: s.x });
    }
    return m;
  }, [ripples, byId]);

  useEffect(() => {
    if (map) onSelectionChange?.(selectedSeats, { stranded, map, toggle });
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

  const fit = useCallback(() => {
    const vp = vpRef.current;
    if (!vp || !dims.current.W) return 1;
    const cs = getComputedStyle(vp);
    const avail = vp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.min(1, avail / dims.current.W);
  }, []);

  const apply = useCallback(
    (s: number) => {
      const { W, H } = dims.current;
      scale.current = s;
      if (mapRef.current) mapRef.current.style.transform = `scale(${s})`;
      if (sizerRef.current) {
        sizerRef.current.style.width = `${W * s}px`;
        sizerRef.current.style.height = `${H * s}px`;
      }
      setEdge(s <= fit() + 0.001 ? "min" : s >= MAX - 0.001 ? "max" : null);
      setNear(s >= NEAR);
      const vp = vpRef.current;
      if (vp && W)
        setMini(
          s > fit() + 0.05
            ? { left: vp.scrollLeft / (W * s), width: Math.min(1, vp.clientWidth / (W * s)) }
            : null,
        );
    },
    [fit],
  );

  const zoomTo = useCallback(
    (target: number, fx?: number, tfx?: number, done?: () => void) => {
      const vp = vpRef.current;
      if (!vp) return;
      const s1 = Math.max(fit(), Math.min(MAX, target));
      const s0 = scale.current;
      const from = fx ?? vp.clientWidth / 2;
      const to = tfx ?? from;
      const cx = (vp.scrollLeft + from) / s0;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t0 = performance.now();
      const step = (now: number) => {
        const k = still ? 1 : Math.min(1, (now - t0) / 380);
        const e = 1 - Math.pow(1 - k, 4);
        const s = s0 + (s1 - s0) * e;
        apply(s);
        vp.scrollLeft = cx * s - (from + (to - from) * e);
        if (k < 1) requestAnimationFrame(step);
        else done?.();
      };
      requestAnimationFrame(step);
    },
    [apply, fit],
  );

  const ready = !!map;
  useLayoutEffect(() => {
    const vp = vpRef.current;
    const el = mapRef.current;
    if (!ready || !vp || !el) return;
    const measure = () => {
      el.style.transform = "none";
      dims.current = { W: el.offsetWidth, H: el.offsetHeight };
      const s = fit();
      apply(s);
      const cs = getComputedStyle(vp);
      vp.scrollLeft = (dims.current.W * s - (vp.clientWidth - parseFloat(cs.paddingLeft) * 2)) / 2;
    };
    measure();
    let w = vp.clientWidth;
    const ro = new ResizeObserver(() => {
      if (vp.clientWidth === w) return;
      w = vp.clientWidth;
      measure();
    });
    ro.observe(vp);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [ready, fit, apply]);

  useEffect(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; s: number } | null = null;
    const dist = () => {
      const [a, b] = [...pts.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) pinch = { d: dist(), s: scale.current };
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || pts.size !== 2) return;
      const [a, b] = [...pts.values()];
      const fx = (a.x + b.x) / 2 - vp.getBoundingClientRect().left;
      const s = Math.max(fit(), Math.min(MAX, (pinch.s * dist()) / pinch.d));
      const cx = (vp.scrollLeft + fx) / scale.current;
      apply(s);
      vp.scrollLeft = cx * s - fx;
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const fx = e.clientX - vp.getBoundingClientRect().left;
      const cx = (vp.scrollLeft + fx) / scale.current;
      apply(Math.max(fit(), Math.min(MAX, scale.current * Math.exp(-e.deltaY / 200))));
      vp.scrollLeft = cx * scale.current - fx;
    };
    vp.addEventListener("pointerdown", down);
    vp.addEventListener("pointermove", move);
    vp.addEventListener("pointerup", up);
    vp.addEventListener("pointercancel", up);
    vp.addEventListener("wheel", wheel, { passive: false });
    return () => {
      vp.removeEventListener("pointerdown", down);
      vp.removeEventListener("pointermove", move);
      vp.removeEventListener("pointerup", up);
      vp.removeEventListener("pointercancel", up);
      vp.removeEventListener("wheel", wheel);
    };
  }, [ready, fit, apply]);

  const hideTip = () => tipRef.current && (tipRef.current.style.opacity = "0");
  useEffect(() => {
    addEventListener("scroll", hideTip, { passive: true });
    return () => removeEventListener("scroll", hideTip);
  }, []);

  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-seat-id]");
    const s = el && byId.get(el.dataset.seatId!);
    if (!el || !s) return;
    const vp = vpRef.current!;
    if (e.detail && scale.current < NEAR && matchMedia("(pointer: coarse)").matches) {
      zoomTo(1, e.clientX - vp.getBoundingClientRect().left, vp.clientWidth / 2);
      return;
    }
    if (selectedSet.has(s.id)) {
      el.classList.remove("bk-out");
      void el.offsetWidth;
      el.classList.add("bk-out");
    } else el.classList.remove("bk-out");
    pick(s);
  };

  const pick = (s: SeatMapSeat) => {
    setFocusId(s.id);
    if (s.state === "available" && !selectedSet.has(s.id)) navigator.vibrate?.(8);
    else if (selectedSet.has(s.id)) navigator.vibrate?.(4);
    setDetailId(s.id);
    toggle(s);
  };

  const undo = () => {
    const last = byId.get(selected[selected.length - 1]);
    if (!last) return;
    toggle(last);
    toast({ title: fill(labels.undone, { seat: last.label }), tone: "neutral" });
  };

  const clearAll = async () => {
    await clear();
    toast({ title: labels.cleared, tone: "neutral" });
  };

  const rowBest = async (row: string) => {
    if (!(await holdBest(bestCount, bestCat, { row, maxPricePaise: maxPrice ?? undefined })))
      return;
    navigator.vibrate?.([6, 40, 6]);
  };

  const onScroll = () => {
    const vp = vpRef.current;
    const { W } = dims.current;
    if (vp && W && scale.current > fit() + 0.05)
      setMini({
        left: vp.scrollLeft / (W * scale.current),
        width: Math.min(1, vp.clientWidth / (W * scale.current)),
      });
  };

  const jump = (e: React.MouseEvent<HTMLButtonElement>) => {
    const vp = vpRef.current;
    if (!vp) return;
    const r = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - r.left) / r.width;
    vp.scrollTo({
      left: frac * dims.current.W * scale.current - vp.clientWidth / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  const onPointerOver = (e: React.PointerEvent) => {
    if (!matchMedia("(hover: hover)").matches) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-seat-id]");
    const s = el && byId.get(el.dataset.seatId!);
    if (onSit) highlightSeat(s?.id ?? null);
    if (!el || !s) return hideTip();
    const r = el.getBoundingClientRect();
    showTip(s, r.left + r.width / 2, r.top);
  };

  const showTip = (s: SeatMapSeat, x: number, y: number) => {
    const tip = tipRef.current;
    if (!tip) return;
    const free = s.state === "available" || selectedSet.has(s.id);
    tip.firstElementChild!.textContent = s.label;
    tip.lastElementChild!.textContent = free
      ? ` · ${labels.categories[s.category]} · ${formatINR(s.pricePaise)}`
      : ` · ${labels.legendTaken}`;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
    tip.style.opacity = "1";
  };

  const view = (s: SeatMapSeat) => (onSit ?? setViewSeat)(s);

  useEffect(() => {
    if (!onSit) return;
    const mark = (id: string | null) => {
      mapRef.current?.querySelector("[data-hover]")?.removeAttribute("data-hover");
      if (id)
        mapRef.current?.querySelector(`[data-seat-id="${id}"]`)?.setAttribute("data-hover", "");
    };
    const free = (s?: SeatMapSeat) => !!s && (s.state === "available" || selectedSet.has(s.id));
    world.onHover = (id) => {
      const s = id ? byId.get(id) : undefined;
      mark(id);
      document.documentElement.style.cursor = free(s) ? "pointer" : "";
      if (s) showTip(s, pointer.current.x, pointer.current.y - 8);
      else hideTip();
    };
    world.onPick = (id) => {
      const s = byId.get(id);
      if (!s) return;
      if (!matchMedia("(pointer: coarse)").matches) pick(s);
      else if (free(s)) onSit(s);
    };
    return () => {
      world.onHover = world.onPick = null;
    };
  });
  useEffect(() => {
    if (!onSit) return;
    const move = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY };
      const tip = tipRef.current;
      if (!tip || !mapRef.current?.querySelector("[data-hover]")) return;
      tip.style.left = `${e.clientX}px`;
      tip.style.top = `${e.clientY - 8}px`;
    };
    addEventListener("pointermove", move, { passive: true });
    return () => {
      removeEventListener("pointermove", move);
      document.documentElement.style.cursor = "";
    };
  }, [onSit]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && selected.length && onSubmit) {
      e.preventDefault();
      return onSubmit();
    }
    if (!map || !focusId) return;
    if (e.key === "+" || e.key === "=") return zoomTo(scale.current + 0.25);
    if (e.key === "-") return zoomTo(scale.current - 0.25);
    const cur = byId.get(focusId);
    if (e.key === "v" && cur) return view(cur);
    const d = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<
        string,
        [number, number]
      >
    )[e.key];
    if (!cur || !d) return;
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
    if (!next) return;
    setFocusId(next.id);
    const id = next.id;
    requestAnimationFrame(() =>
      mapRef.current?.querySelector<HTMLElement>(`[data-seat-id="${id}"]`)?.focus(),
    );
  };

  const best = async () => {
    if (!(await holdBest(bestCount, bestCat, { maxPricePaise: maxPrice ?? undefined }))) return;
    navigator.vibrate?.([6, 40, 6]);
    requestAnimationFrame(() => {
      const el = mapRef.current?.querySelector<HTMLElement>('[aria-checked="true"]');
      const show = (block: ScrollLogicalPosition) =>
        el?.scrollIntoView({
          block,
          inline: "center",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      if (scale.current < NEAR && matchMedia("(pointer: coarse)").matches)
        zoomTo(1, undefined, undefined, () => show("center"));
      else show("nearest");
    });
  };

  const width = map ? map.screen.columns * CELL - (CELL - SEAT) : 0;
  const cats = map?.categories.filter((c) => MAIN(c.category)) ?? [];
  const prices = [...new Set(cats.map((c) => c.pricePaise))].sort((a, b) => a - b);
  const detail = byId.get(
    detailId && (selectedSet.has(detailId) || byId.get(detailId)?.state === "available")
      ? detailId
      : selected[selected.length - 1],
  );
  const special = {
    recliner: !!map?.seats.some((s) => s.category === "recliner"),
    couple: !!map?.seats.some((s) => s.pairId && s.category !== "recliner"),
    companion: !!map?.seats.some((s) => s.category === "companion"),
  };

  return (
    <section
      className={cn("bk-stage", className)}
      aria-label={labels.seatMapLabel}
      aria-busy={!map && !error}
    >
      {lead}
      {showBestAvailable && map && (
        <div className="bk-best">
          <Counter
            value={bestCount}
            onChange={setBestCount}
            min={1}
            max={maxSeats}
            label={labels.seatsFor}
            less={fill(labels.less, { what: labels.seatsFor })}
            more={fill(labels.more, { what: labels.seatsFor })}
          />
          <button
            type="button"
            className="bk-best-btn"
            aria-busy={busy || undefined}
            onClick={best}
          >
            {busy ? (
              <span className="bk-dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z" />
              </svg>
            )}
            {labels.bestAvailable}
          </button>
          {cats.length > 1 && (
            <div className="bk-best-cats" role="group" aria-label={labels.bestIn}>
              {[undefined, ...cats.map((c) => c.category)].map((c) => (
                <button
                  key={c ?? "any"}
                  type="button"
                  aria-pressed={bestCat === c}
                  onClick={() => setBestCat(c)}
                  className="bk-pill bk-sm"
                >
                  {c ? labels.categories[c] : labels.anyCategory}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {map?.deal && (
        <p className="bk-deal" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M3.5 12.5 11 5h8v8l-7.5 7.5a1.5 1.5 0 0 1-2 0l-6-6a1.5 1.5 0 0 1 0-2Z" />
            <circle cx="15.5" cy="8.5" r="1.3" />
          </svg>
          {fill(labels.deal[map.deal.kind] ?? "", { pct: map.deal.percent })}
        </p>
      )}

      {map && (prices.length > 1 || selected.length > 0) && (
        <div className="bk-tools">
          {prices.length > 1 && (
            <div className="bk-best-cats" role="group" aria-label={labels.priceFilter}>
              {[null, ...prices.slice(0, -1)].map((p) => (
                <button
                  key={p ?? "any"}
                  type="button"
                  aria-pressed={maxPrice === p}
                  onClick={() => setMaxPrice(p)}
                  className="bk-pill bk-sm"
                >
                  {p == null ? labels.priceAny : fill(labels.priceUpTo, { price: formatINR(p) })}
                </button>
              ))}
            </div>
          )}
          {selected.length > 0 && (
            <div className="bk-edit">
              <button type="button" className="bk-pill bk-sm" onClick={undo}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden
                >
                  <path d="M9 14 4 9l5-5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" strokeLinecap="round" />
                </svg>
                {labels.undo}
              </button>
              <button type="button" className="bk-pill bk-sm" onClick={clearAll}>
                {labels.clear}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="bk-screen" aria-hidden>
        <div>
          {backdrop && (
            <Image
              src={backdrop}
              alt=""
              fill
              priority
              sizes="(max-width: 767px) 86vw, 760px"
              unoptimized={!backdrop.startsWith("https://image.tmdb.org/")}
            />
          )}
        </div>
        <p>{labels.screen}</p>
      </div>

      {error ? (
        <div className="bk-map-state" role="alert">
          <p>{labels.error}</p>
          <button type="button" className="bk-pill" onClick={() => reload()}>
            {labels.retry}
          </button>
        </div>
      ) : !map ? (
        <div className="bk-map-state" aria-label={labels.loading}>
          <div className="bk-ghost-map" aria-hidden>
            {Array.from({ length: 180 }, (_, i) => (
              <i key={i} style={{ "--i": i % 18 } as React.CSSProperties} />
            ))}
          </div>
        </div>
      ) : (
        <div className="bk-vp" ref={vpRef} onScroll={onScroll}>
          <div className="bk-sizer" ref={sizerRef}>
            <div
              ref={mapRef}
              role="group"
              aria-label={`${labels.seatMapLabel}, ${map.screen.name}`}
              className="bk-map"
              onClick={onClick}
              onKeyDown={onKeyDown}
              onFocus={(e) => {
                const id = (e.target as HTMLElement).dataset.seatId;
                if (!id) return;
                setFocusId(id);
                if (onSit) highlightSeat(id);
              }}
              onPointerOver={onPointerOver}
              onPointerLeave={() => {
                hideTip();
                if (onSit) highlightSeat(null);
              }}
            >
              {plan.map((l) =>
                l.kind === "zone" ? (
                  <div key={l.key} className="bk-zone">
                    <b>{labels.categories[l.category]}</b>
                    <span className="bk-num">{formatINR(l.pricePaise)}</span>
                  </div>
                ) : l.kind === "gap" ? (
                  <div key={l.key} style={{ height: l.size * CELL * 0.5 }} aria-hidden />
                ) : (
                  <div key={l.key} className="bk-row">
                    <button
                      type="button"
                      className="bk-rowbtn"
                      tabIndex={-1}
                      title={fill(labels.rowBest, { count: bestCount, row: l.label })}
                      aria-label={fill(labels.rowBest, { count: bestCount, row: l.label })}
                      onClick={() => rowBest(l.label)}
                    >
                      {l.label}
                    </button>
                    <div style={{ width }}>
                      {l.seats.map(({ seat, pair }) => (
                        <Seat
                          key={seat.id}
                          seat={seat}
                          pair={pair}
                          selected={selectedSet.has(seat.id)}
                          focused={focusId === seat.id}
                          gone={gone.has(seat.id)}
                          dim={maxPrice != null && seat.pricePaise > maxPrice}
                          labels={labels}
                        />
                      ))}
                      {ringsByRow.get(l.label)?.map((r) => (
                        <span
                          key={r.key}
                          className="bk-ring"
                          data-kind={r.kind}
                          style={{ left: r.x * CELL, width: SEAT }}
                          aria-hidden
                        />
                      ))}
                    </div>
                    <span aria-hidden>{l.label}</span>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      )}

      {map && mini && (
        <button
          type="button"
          className="bk-mini bk-material"
          aria-label={labels.overview}
          onClick={jump}
        >
          <svg
            viewBox={`0 0 ${map.screen.columns} ${(map.rows.at(-1)?.y ?? 0) + 1}`}
            preserveAspectRatio="none"
            aria-hidden
          >
            {map.seats.map((s) => (
              <rect
                key={s.id}
                x={s.x + 0.15}
                y={s.y + 0.15}
                width={0.7}
                height={0.7}
                rx={0.2}
                className={
                  selectedSet.has(s.id)
                    ? "bk-mini-sel"
                    : s.state === "available"
                      ? "bk-mini-free"
                      : undefined
                }
              />
            ))}
            <rect
              className="bk-mini-win"
              x={mini.left * map.screen.columns}
              y={0}
              width={mini.width * map.screen.columns}
              height={(map.rows.at(-1)?.y ?? 0) + 1}
            />
          </svg>
        </button>
      )}

      {map && (
        <p className="bk-hint" style={{ opacity: near ? 0 : 1 }}>
          <span className="bk-hint-touch">{labels.hint}</span>
          <span className="bk-hint-keys">{labels.keys}</span>
        </p>
      )}

      {detail && (
        <div className="bk-detail" data-stage-ui role="status" aria-label={labels.details}>
          <div className="min-w-0">
            <p>
              <b className="bk-num">{detail.label}</b> · {labels.categories[detail.category]}
              {detail.pairId && detail.category !== "recliner"
                ? ` · ${labels.legendCouple}`
                : ""} · <span className="bk-num">{formatINR(detail.pricePaise)}</span>
            </p>
            <p className="bk-detail-hints">
              {seatHints(detail, map!)
                .map((h) => labels.hints[h])
                .join(" · ")}
            </p>
          </div>
          <button
            type="button"
            className="bk-sit"
            data-lit={!!onSit || undefined}
            onClick={() => view(detail)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
              <circle cx="12" cy="12" r="2.8" />
            </svg>
            {onSit ? labels.sitHere : labels.viewFromSeat}
          </button>
        </div>
      )}

      {map && (
        <ViewFromSeat
          seat={viewSeat}
          map={map}
          backdrop={backdrop}
          labels={labels}
          onClose={() => setViewSeat(null)}
        />
      )}

      {map && (
        <>
          <div className="bk-legend" aria-hidden>
            <span>
              <i />
              {labels.legendAvailable}
            </span>
            <span>
              <i className="bk-l-sel" />
              {labels.legendSelected}
            </span>
            <span>
              <i className="bk-l-taken" />
              {labels.legendTaken}
            </span>
            {map.seats.some((s) => s.category === "wheelchair") && (
              <span>
                <i className="bk-l-wheel">
                  <Wheel />
                </i>
                {labels.legendWheelchair}
              </span>
            )}
            {special.companion && (
              <span>
                <i className="bk-l-comp" />
                {labels.legendCompanion}
              </span>
            )}
            {special.recliner && (
              <span>
                <i className="bk-l-rec" />
                {labels.legendRecliner}
              </span>
            )}
            {special.couple && (
              <span>
                <i className="bk-l-couple" />
                {labels.legendCouple}
              </span>
            )}
          </div>
          <div className="bk-zoom">
            <button
              type="button"
              aria-label={labels.zoomOut}
              disabled={edge === "min"}
              onClick={() => zoomTo(scale.current - 0.25)}
            >
              {icon("M5 12h14")}
            </button>
            <button
              type="button"
              aria-label={labels.zoomIn}
              disabled={edge === "max"}
              onClick={() => zoomTo(scale.current + 0.25)}
            >
              {icon("M12 5v14M5 12h14")}
            </button>
          </div>
        </>
      )}

      {stranded.length > 0 && (
        <p className="bk-warn" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
          </svg>
          {fill(labels.strandedWarning, { seats: stranded.join(", ") })}
        </p>
      )}

      <div className="bk-tip bk-material" ref={tipRef} aria-hidden>
        <b />
        <span />
      </div>
    </section>
  );
}
