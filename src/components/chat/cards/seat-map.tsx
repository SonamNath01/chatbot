"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { seatAriaLabel, strandedSingles, suggestBestSeats } from "@/lib/booking/seat-rules";
import type { CardFilm, CardShow, SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill, inr, time12 } from "../format";

const STROKE: Record<SeatCategory, string> = {
  classic: "var(--color-seat-classic)",
  prime: "var(--color-seat-prime)",
  recliner: "var(--color-seat-recliner)",
  wheelchair: "var(--color-go)",
  companion: "var(--color-go)",
};
const CELL = 14;
const GAP = 3;

type LiveChange = { seatId: string; label: string; state: "available" | "held" | "booked" };

/**
 * Compact, chat-sized seat map. Same data and rules as the full map: live updates over SSE,
 * best-available suggestions, single-gap warnings, keyboard navigation and full seat labels.
 */
export function SeatMapCard({ showId, show, film, suggested, count }: { showId: string; show: CardShow; film: CardFilm; suggested: string[]; count: number }) {
  const { t, chat, live, locale, reduced } = useChatCtx();
  const [map, setMap] = useState<SeatMapData | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [zoom, setZoom] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [rippling, setRippling] = useState<Set<string>>(new Set());
  const seedOnce = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/shows/${showId}/seats`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as SeatMapData;
      setMap(data);
      setFailed(false);
      if (!seedOnce.current) {
        seedOnce.current = true;
        const byLabel = new Map(data.seats.map((s) => [s.label, s]));
        const fromSuggest = suggested.map((l) => byLabel.get(l)).filter((s): s is SeatMapSeat => !!s && s.state === "available");
        const mine = data.seats.filter((s) => s.mine);
        const pre = mine.length ? mine : fromSuggest.length ? fromSuggest : suggestBestSeats(data, Math.max(1, count));
        setSelected(pre.map((s) => s.id));
      }
    } catch {
      setFailed(true);
    }
  }, [showId, suggested, count]);

  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  useEffect(() => {
    if (!live) return;
    const es = new EventSource(`/api/shows/${showId}/live`);
    es.onmessage = (e) => {
      try {
        const ev = JSON.parse(e.data) as { type: string; changes?: LiveChange[] };
        if (ev.type !== "seats" || !ev.changes) return;
        setMap((m) => {
          if (!m) return m;
          const ch = new Map(ev.changes!.map((c) => [c.seatId, c]));
          return { ...m, seats: m.seats.map((s) => (ch.has(s.id) && !s.mine ? { ...s, state: ch.get(s.id)!.state } : s)) };
        });
        const taken = ev.changes.filter((c) => c.state !== "available");
        setSelected((sel) => {
          const lost = taken.filter((c) => sel.includes(c.seatId));
          if (lost.length) setFlash(`${lost.map((l) => l.label).join(", ")} — just taken`);
          return sel.filter((id) => !taken.some((c) => c.seatId === id));
        });
        if (taken.length) {
          setRippling(new Set(taken.map((c) => c.seatId)));
          setTimeout(() => setRippling(new Set()), 900);
        }
      } catch {}
    };
    return () => es.close();
  }, [showId, live]);

  useEffect(() => {
    if (!flash) return;
    const tm = setTimeout(() => setFlash(null), 3200);
    return () => clearTimeout(tm);
  }, [flash]);

  const layout = useMemo(() => {
    if (!map) return null;
    const maxX = Math.max(...map.seats.map((s) => s.x));
    const maxY = Math.max(...map.seats.map((s) => s.y));
    return { w: (maxX + 1) * (CELL + GAP) + 28, h: (maxY + 1) * (CELL + GAP) + 44 };
  }, [map]);

  const seatById = useMemo(() => new Map(map?.seats.map((s) => [s.id, s]) ?? []), [map]);
  const selectable = (s: SeatMapSeat) => s.state === "available" || !!s.mine;

  const toggle = (s: SeatMapSeat) => {
    if (!live || !selectable(s)) return;
    setSelected((sel) => (sel.includes(s.id) ? sel.filter((x) => x !== s.id) : sel.length >= 10 ? sel : [...sel, s.id]));
  };

  const best = () => {
    if (!map) return;
    const b = suggestBestSeats(map, Math.max(1, count || selected.length || 2));
    if (b.length) setSelected(b.map((s) => s.id));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!map) return;
    const cur = seatById.get(focusId ?? "") ?? map.seats.find((s) => selectable(s)) ?? map.seats[0];
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key in dirs) {
      e.preventDefault();
      const [dx, dy] = dirs[e.key];
      const candidates = map.seats.filter((s) => (dx ? s.y === cur.y && Math.sign(s.x - cur.x) === dx : Math.sign(s.y - cur.y) === dy));
      const next = candidates.sort((a, b) => (dx ? Math.abs(a.x - cur.x) - Math.abs(b.x - cur.x) : Math.abs(a.y - cur.y) - Math.abs(b.y - cur.y) || Math.abs(a.x - cur.x) - Math.abs(b.x - cur.x)))[0];
      if (next) setFocusId(next.id);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      toggle(cur);
      setFocusId(cur.id);
    }
  };

  const stranded = map ? strandedSingles(map, selected) : [];
  const total = selected.reduce((s, id) => s + (seatById.get(id)?.pricePaise ?? 0), 0);
  const labels = selected.map((id) => seatById.get(id)?.label).filter(Boolean) as string[];
  const focused = seatById.get(focusId ?? "");

  return (
    <div className="overflow-hidden border border-house-3 bg-house text-house-ink">
      <div className="flex items-baseline justify-between gap-3 px-3.5 pt-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[19px] leading-tight">{film.title}</p>
          <p className="micro mt-0.5 truncate text-house-ink-3">
            {time12(show.startsAt)} · {show.screenName} · {show.format.toUpperCase()}
          </p>
        </div>
        <button type="button" onClick={() => setZoom((z) => !z)} className="micro shrink-0 border border-house-3 px-2 py-1 text-house-ink-3 hover:text-house-ink" aria-pressed={zoom}>
          {zoom ? "1×" : "2×"}
        </button>
      </div>

      <div className="relative mt-2">
        {!map && !failed ? (
          <div className="mx-3.5 mb-3 h-40 animate-pulse bg-house-2" />
        ) : failed ? (
          <div className="px-3.5 pb-4 text-[13px] text-house-ink-3">
            {t.errorGeneric}{" "}
            <button type="button" className="underline" onClick={load}>
              {t.retry}
            </button>
          </div>
        ) : (
          <div className={`max-h-[300px] overflow-auto ${zoom ? "" : "overflow-x-hidden"} [scrollbar-width:thin]`}>
            <div className="mx-auto mb-1 w-[78%]" aria-hidden>
              <svg viewBox="0 0 100 10" className="block w-full" preserveAspectRatio="none">
                <path d="M2 8 Q50 -2 98 8" fill="none" stroke="var(--color-screen-light)" strokeWidth="1.6" />
                <path d="M10 9 L90 9 L70 10 L30 10 Z" fill="var(--color-screen-light)" opacity="0.06" />
              </svg>
              <p className="micro text-center text-[9px] text-house-ink-3">{t.screenThisWay}</p>
            </div>
            <svg
              ref={svgRef}
              role="grid"
              aria-label={`${film.title}, ${time12(show.startsAt)}`}
              tabIndex={live ? 0 : -1}
              onKeyDown={onKey}
              onFocus={() => !focusId && map && setFocusId((map.seats.find(selectable) ?? map.seats[0]).id)}
              aria-activedescendant={focusId ? `seat-${showId}-${focusId}` : undefined}
              viewBox={`0 0 ${layout!.w} ${layout!.h}`}
              style={{ width: zoom ? layout!.w * 1.6 : "100%", touchAction: "manipulation" }}
              className="mx-auto block px-1 outline-none focus-visible:outline-2 focus-visible:outline-house-ink"
            >
              {map!.rows.map((r) => (
                <text key={r.label} x={4} y={r.y * (CELL + GAP) + CELL - 3 + 4} fontSize="8" fontFamily="var(--font-mono)" fill="var(--color-house-ink-3)">
                  {r.label}
                </text>
              ))}
              {map!.seats.map((s) => {
                const sel = selected.includes(s.id);
                const x = s.x * (CELL + GAP) + 16;
                const y = s.y * (CELL + GAP) + 4;
                const taken = s.state === "booked" || (s.state === "held" && !s.mine);
                return (
                  <motion.g
                    key={s.id}
                    id={`seat-${showId}-${s.id}`}
                    role="gridcell"
                    aria-label={seatAriaLabel(s, sel)}
                    aria-selected={sel}
                    aria-disabled={!selectable(s)}
                    onClick={() => {
                      setFocusId(s.id);
                      toggle(s);
                    }}
                    whileHover={!reduced && selectable(s) ? { y: -1.5 } : undefined}
                    transition={{ type: "spring", stiffness: 500, damping: 18 }}
                    style={{ cursor: selectable(s) && live ? "pointer" : "default" }}
                  >
                    <rect x={x - 1.5} y={y - 1.5} width={CELL + 3} height={CELL + 3} fill="transparent" />
                    <rect
                      x={x}
                      y={y}
                      width={CELL}
                      height={CELL - 2}
                      rx={s.category === "recliner" ? 3.5 : 2}
                      fill={sel ? "var(--color-exit)" : s.state === "booked" ? "var(--color-house-3)" : "var(--color-house-2)"}
                      stroke={sel ? "var(--color-exit)" : taken ? (s.state === "held" ? "var(--color-house-ink-3)" : "none") : s.state === "blocked" ? "var(--color-house-3)" : STROKE[s.category]}
                      strokeWidth={1.2}
                      strokeDasharray={s.state === "held" && !s.mine ? "2 1.5" : s.category === "companion" ? "3 1.5" : undefined}
                      style={{ transition: "fill 240ms, stroke 240ms" }}
                    />
                    {s.state === "booked" ? <path d={`M${x + 4} ${y + 3.5}l6 5M${x + 10} ${y + 3.5}l-6 5`} stroke="var(--color-house-ink-3)" strokeWidth="0.9" /> : null}
                    {s.category === "wheelchair" && !sel ? <circle cx={x + CELL / 2} cy={y + 5.5} r={2} fill="var(--color-go)" /> : null}
                    {sel ? (
                      <text x={x + CELL / 2} y={y + 8.6} fontSize="6.4" textAnchor="middle" fontFamily="var(--font-mono)" fill="#fff">
                        {s.number}
                      </text>
                    ) : null}
                    {rippling.has(s.id) && !reduced ? (
                      <motion.circle cx={x + CELL / 2} cy={y + CELL / 2} r={4} fill="none" stroke="var(--color-house-ink)" initial={{ r: 4, opacity: 0.8 }} animate={{ r: 16, opacity: 0 }} transition={{ duration: 0.8 }} />
                    ) : null}
                    {focusId === s.id ? <rect x={x - 2} y={y - 2} width={CELL + 4} height={CELL + 2} fill="none" stroke="var(--color-house-ink)" strokeWidth="1" rx="3" /> : null}
                  </motion.g>
                );
              })}
            </svg>
          </div>
        )}
        <AnimatePresence>
          {flash ? (
            <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="micro absolute top-1 left-1/2 -translate-x-1/2 bg-house-ink px-2 py-1 text-house" role="status">
              {flash}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      {map ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-3.5 pt-2 text-[11px] text-house-ink-3">
          {map.categories.map((c) => (
            <span key={c.category} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] border-[1.5px]" style={{ borderColor: STROKE[c.category] }} />
              <span className="capitalize">{c.category}</span>
              <span className="font-mono">{inr(c.pricePaise)}</span>
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-3 border-t border-house-3 px-3.5 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate font-mono text-[13px] tabular" aria-live="polite">
            {labels.length ? labels.join(" · ") : fill(t.seatsFor, { count: count || 2 })}
          </p>
          <p className="font-mono text-[15px] tabular">{labels.length ? inr(total) : ""}</p>
        </div>
        {focused ? <p className="sr-only" aria-live="polite">{seatAriaLabel(focused, selected.includes(focused.id))}</p> : null}
        {stranded.length ? <p className="mt-1.5 text-[12px] text-seat-prime">Leaves a single seat ({stranded.join(", ")}) on its own. Shift one seat over?</p> : null}
        {live ? (
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={best} className="h-10 rounded-xs border border-house-3 px-3 text-[13px] text-house-ink hover:border-house-ink">
              {t.bestAvailable}
            </button>
            <button
              type="button"
              disabled={!selected.length || chat.busy}
              onClick={() =>
                chat.send({
                  message: `Hold ${labels.join(", ")}`,
                  display: `${t.holdSeats}: ${labels.join(", ")}`,
                  action: { type: "hold_seats", payload: { showId, seatIds: selected, labels } },
                })
              }
              className="h-10 flex-1 rounded-xs bg-exit text-[13px] font-medium text-white transition-colors hover:bg-exit-ink disabled:opacity-40"
            >
              {t.holdSeats}
              {selected.length ? ` · ${selected.length}` : ""}
            </button>
          </div>
        ) : null}
        <a href={`/${locale}/book/${showId}`} className="micro mt-2.5 inline-block text-house-ink-3 underline-offset-4 hover:text-house-ink hover:underline">
          {t.openFullMap} →
        </a>
      </div>
    </div>
  );
}
