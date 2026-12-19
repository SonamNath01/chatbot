"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { seatAriaLabel, strandedSingles, suggestBestSeats } from "@/lib/booking/seat-rules";
import type { CardFilm, CardShow, SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill, inr, time12 } from "../format";
import { ArrowIcon } from "../icons";
import { buzz } from "./primitives";

const FILL: Record<SeatCategory, string> = {
  classic: "rgba(244,241,234,0.2)",
  prime: "rgba(244,241,234,0.27)",
  recliner: "rgba(244,241,234,0.36)",
  wheelchair: "transparent",
  companion: "rgba(166,211,160,0.28)",
};
const CELL = 14;
const GAP = 4;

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
    return { w: (maxX + 1) * (CELL + GAP) + 28, h: (maxY + 1) * (CELL + GAP) };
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
    <div className="c-card">
      <div className="c-card-h">
        <b>{film.title}</b>
        <span className="flex shrink-0 items-center gap-2">
          {time12(show.startsAt)} · {show.screenName}
          <button
            type="button"
            onClick={() => setZoom((z) => !z)}
            className="c-ghost"
            style={{ height: 28, padding: "0 10px", fontSize: 12.5 }}
            aria-pressed={zoom}
          >
            {zoom ? "1×" : "2×"}
          </button>
        </span>
      </div>

      <div className="c-screen" aria-hidden>
        <div
          style={film.backdropUrl ? { backgroundImage: `url(${film.backdropUrl})` } : undefined}
        />
        <p>{t.screenThisWay}</p>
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
              style={{ width: zoom ? layout!.w * 1.6 : "100%", touchAction: "manipulation" }}
            >
              {map!.rows.map((r) => (
                <text
                  key={r.label}
                  x={4}
                  y={r.y * (CELL + GAP) + CELL - 3}
                  fontSize="8"
                  fontWeight="600"
                  fill="rgba(244,241,234,0.45)"
                >
                  {r.label}
                </text>
              ))}
              {map!.seats.map((s) => {
                const sel = selected.includes(s.id);
                const x = s.x * (CELL + GAP) + 16;
                const y = s.y * (CELL + GAP);
                const free = selectable(s) && live;
                const wheel = s.category === "wheelchair";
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
                    onClick={() => {
                      setFocusId(s.id);
                      toggle(s);
                    }}
                    style={{ cursor: free ? "pointer" : "default" }}
                  >
                    <rect
                      x={x - 2}
                      y={y - 2}
                      width={CELL + 4}
                      height={CELL + 4}
                      fill="transparent"
                    />
                    <rect
                      className="s"
                      x={x}
                      y={y}
                      width={CELL}
                      height={CELL - 1}
                      rx={4}
                      fill={
                        sel
                          ? "#f3b65b"
                          : !selectable(s)
                            ? "rgba(244,241,234,0.05)"
                            : FILL[s.category]
                      }
                      stroke={
                        sel
                          ? "none"
                          : s.state === "held" && !s.mine
                            ? "rgba(244,241,234,0.28)"
                            : wheel && selectable(s)
                              ? "rgba(166,211,160,0.75)"
                              : "none"
                      }
                      strokeWidth={1.2}
                      strokeDasharray={s.state === "held" && !s.mine ? "2 1.5" : undefined}
                    />
                    {wheel && !sel && selectable(s) ? (
                      <circle cx={x + CELL / 2} cy={y + CELL / 2 - 0.5} r={2.2} fill="#a6d3a0" />
                    ) : null}
                    {sel ? (
                      <text
                        x={x + CELL / 2}
                        y={y + 9.4}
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
              <i
                style={
                  c.category === "wheelchair"
                    ? { boxShadow: "inset 0 0 0 1.5px rgba(166,211,160,0.75)" }
                    : { background: FILL[c.category] }
                }
              />
              <span className="capitalize">{c.category}</span>
              <span className="tabular">{inr(c.pricePaise)}</span>
            </span>
          ))}
          <span>
            <i style={{ background: "#f3b65b" }} />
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
          <button
            type="button"
            onClick={best}
            className="c-btn ghost"
            style={{ height: 44, fontSize: 14 }}
          >
            {t.bestAvailable}
          </button>
          <button
            type="button"
            className="c-btn flex-1"
            style={{ height: 44, fontSize: 14 }}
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
