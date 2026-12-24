"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { seatAriaLabel, strandedSingles, suggestBestSeats } from "@/lib/booking/seat-rules";
import type { CardFilm, CardShow, SeatMapData, SeatMapSeat } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill, inr, time12 } from "../format";
import { ArrowIcon } from "../icons";
import { bend, CELL, GAP, HallScreen, seatPath, STEP } from "./hall";
import { buzz } from "./primitives";

type LiveChange = { seatId: string; label: string; state: "available" | "held" | "booked" };

/**
 * Compact, chat-sized seat map. Same data and rules as the full map: live updates over SSE,
 * best-available suggestions, single-gap warnings, keyboard navigation and full seat labels.
 */
export function SeatMapCard({
  showId,
  show,
  film,
  suggested,
  count,
}: {
  showId: string;
  show: CardShow;
  film: CardFilm;
  suggested: string[];
  count: number;
}) {
  const { t, chat, live, locale, reduced } = useChatCtx();
  const [map, setMap] = useState<SeatMapData | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [zoom, setZoom] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [rippling, setRippling] = useState<Set<string>>(new Set());
  const seedOnce = useRef(false);
  const holding = useRef(false);
  useEffect(() => {
    holding.current = chat.busy;
  }, [chat.busy]);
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
        const fromSuggest = suggested
          .map((l) => byLabel.get(l))
          .filter((s): s is SeatMapSeat => !!s && s.state === "available");
        const mine = data.seats.filter((s) => s.mine);
        const pre = mine.length
          ? mine
          : fromSuggest.length
            ? fromSuggest
            : suggestBestSeats(data, Math.max(1, count));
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
          return {
            ...m,
            seats: m.seats.map((s) =>
              ch.has(s.id) && !s.mine ? { ...s, state: ch.get(s.id)!.state } : s,
            ),
          };
        });
        if (holding.current) return;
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
    return { cols: maxX + 1, w: (maxX + 1) * STEP + 16, h: (maxY + 1) * STEP + CELL };
  }, [map]);

  const seatById = useMemo(() => new Map(map?.seats.map((s) => [s.id, s]) ?? []), [map]);
  const selectable = (s: SeatMapSeat) => s.state === "available" || !!s.mine;

  const toggle = (s: SeatMapSeat) => {
    if (!live || !selectable(s)) return;
    buzz();
    setSelected((sel) =>
      sel.includes(s.id) ? sel.filter((x) => x !== s.id) : sel.length >= 10 ? sel : [...sel, s.id],
    );
  };

  const best = () => {
    if (!map) return;
    const b = suggestBestSeats(map, Math.max(1, count || selected.length || 2));
    if (b.length) setSelected(b.map((s) => s.id));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!map) return;
    const cur = seatById.get(focusId ?? "") ?? map.seats.find((s) => selectable(s)) ?? map.seats[0];
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (e.key in dirs) {
      e.preventDefault();
      const [dx, dy] = dirs[e.key];
      const candidates = map.seats.filter((s) =>
        dx ? s.y === cur.y && Math.sign(s.x - cur.x) === dx : Math.sign(s.y - cur.y) === dy,
      );
      const next = candidates.sort((a, b) =>
        dx
          ? Math.abs(a.x - cur.x) - Math.abs(b.x - cur.x)
          : Math.abs(a.y - cur.y) - Math.abs(b.y - cur.y) ||
            Math.abs(a.x - cur.x) - Math.abs(b.x - cur.x),
      )[0];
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
    <div className="c-hall">
      <div className="c-card-h">
        <b>{film.title}</b>
        <span className="flex shrink-0 items-center gap-2">
          {time12(show.startsAt)} · {show.screenName}
          <button
            type="button"
            onClick={() => setZoom((z) => !z)}
            className="c-ghost"
            aria-pressed={zoom}
          >
            {zoom ? "1×" : "2×"}
          </button>
        </span>
      </div>

      <div className="relative">
        {!map && !failed ? (
          <div className="c-skel h-40" />
        ) : failed ? (
          <div className="c-err" role="alert">
            <span>{t.errorGeneric}</span>
            <button type="button" className="c-ghost" onClick={load}>
              {t.retry}
            </button>
          </div>
        ) : (
          <div className="c-mapbox">
            <HallScreen film={film} />
            <svg
              ref={svgRef}
              role="grid"
              aria-label={`${film.title}, ${time12(show.startsAt)}`}
              tabIndex={live ? 0 : -1}
              onKeyDown={onKey}
              onFocus={() =>
                !focusId && map && setFocusId((map.seats.find(selectable) ?? map.seats[0]).id)
              }
              aria-activedescendant={focusId ? `seat-${showId}-${focusId}` : undefined}
              viewBox={`0 0 ${layout!.w} ${layout!.h}`}
              style={{
                width: zoom ? layout!.w * 2.2 : "100%",
                maxWidth: zoom ? undefined : layout!.cols * 34,
                touchAction: "manipulation",
              }}
            >
              {map!.rows.map((r) => (
                <text
                  key={r.label}
                  x={4}
                  y={r.y * STEP + CELL - 3 + bend(0, layout!.cols)}
                  className="c-row"
                >
                  {r.label}
                </text>
              ))}
              {map!.seats.map((s) => {
                const sel = selected.includes(s.id);
                const x = s.x * STEP + 16;
                const y = s.y * STEP + bend(s.x, layout!.cols);
                const free = selectable(s) && live;
                return (
                  <g
                    key={s.id}
                    id={`seat-${showId}-${s.id}`}
                    className="c-seat"
                    role="gridcell"
                    aria-label={seatAriaLabel(s, sel)}
                    aria-selected={sel}
                    aria-disabled={!selectable(s)}
                    data-free={free && !sel ? "" : undefined}
                    data-cat={s.category}
                    data-state={selectable(s) ? undefined : s.state === "held" ? "held" : "taken"}
                    onClick={() => {
                      setFocusId(s.id);
                      toggle(s);
                    }}
                  >
                    <rect
                      x={x - GAP / 2}
                      y={y - GAP / 2}
                      width={STEP}
                      height={STEP}
                      fill="transparent"
                    />
                    <path className="s" d={seatPath(x, y)} />
                    {s.category === "wheelchair" && !sel && selectable(s) ? (
                      <circle cx={x + CELL / 2} cy={y + CELL / 2} r={2.4} fill="#a6d3a0" />
                    ) : null}
                    {sel ? (
                      <text
                        x={x + CELL / 2}
                        y={y + 10.4}
                        fontSize="6.6"
                        fontWeight="700"
                        textAnchor="middle"
                        fill="#1d1407"
                      >
                        {s.number}
                      </text>
                    ) : null}
                    {rippling.has(s.id) && !reduced ? (
                      <motion.circle
                        cx={x + CELL / 2}
                        cy={y + CELL / 2}
                        r={4}
                        fill="none"
                        stroke="#ff8f6e"
                        initial={{ r: 4, opacity: 0.9 }}
                        animate={{ r: 16, opacity: 0 }}
                        transition={{ duration: 0.8 }}
                      />
                    ) : null}
                    {focusId === s.id ? (
                      <rect
                        x={x - 2}
                        y={y - 2}
                        width={CELL + 4}
                        height={CELL + 3}
                        fill="none"
                        stroke="#f4f1ea"
                        strokeWidth="1.2"
                        rx="5"
                      />
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
        <AnimatePresence>
          {flash ? (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="c-flash"
              role="status"
            >
              {flash}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      {map ? (
        <div className="c-legend">
          {map.categories.map((c) => (
            <span key={c.category}>
              <i data-cat={c.category} />
              <span className="capitalize">{c.category}</span>
              <span className="tabular">{inr(c.pricePaise)}</span>
            </span>
          ))}
          <span>
            <i data-cat="mine" />
            {fill(t.selected, { count: selected.length })}
          </span>
        </div>
      ) : null}

      <div className="c-map-foot">
        <b aria-live="polite">
          {labels.length ? labels.join(", ") : fill(t.seatsFor, { count: count || 2 })}
        </b>
        <span>{labels.length ? inr(total) : ""}</span>
      </div>
      {focused ? (
        <p className="sr-only" aria-live="polite">
          {seatAriaLabel(focused, selected.includes(focused.id))}
        </p>
      ) : null}
      {stranded.length ? (
        <p className="c-warn">
          Leaves a single seat ({stranded.join(", ")}) on its own. Shift one seat over?
        </p>
      ) : null}
      {live ? (
        <div className="c-row-btns">
          <button type="button" onClick={best} className="c-btn ghost">
            {t.bestAvailable}
          </button>
          <button
            type="button"
            className="c-btn flex-1"
            disabled={!selected.length || chat.busy}
            onClick={() =>
              chat.send({
                message: `Hold ${labels.join(", ")}`,
                display: `${t.holdSeats}: ${labels.join(", ")}`,
                action: { type: "hold_seats", payload: { showId, seatIds: selected, labels } },
              })
            }
          >
            {t.holdSeats}
            {selected.length ? ` · ${selected.length}` : ""}
          </button>
        </div>
      ) : null}
      <a href={`/${locale}/book/${showId}`} className="c-link">
        {t.openFullMap}
        <ArrowIcon />
      </a>
    </div>
  );
}
