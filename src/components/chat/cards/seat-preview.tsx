"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import type { CardFilm, CardShow, SeatMapData } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, time12 } from "../format";
import { HallScreen, bend, CELL, GAP, seatPath, STEP } from "./hall";
import { buzz } from "./primitives";

const SeatMapCard = lazy(() => import("./seat-map").then((m) => ({ default: m.SeatMapCard })));

type Props = {
  showId: string;
  show: CardShow;
  film: CardFilm;
  suggested: string[];
  count: number;
};

/** A small dot preview of the hall; the interactive seat map loads only when it is opened. */
export function SeatPreviewCard(p: Props) {
  const { t, live, locale } = useChatCtx();
  const [open, setOpen] = useState(false);
  const [map, setMap] = useState<SeatMapData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (open) return;
    const ctrl = new AbortController();
    fetch(`/api/shows/${p.showId}/seats`, { cache: "no-store", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setMap)
      .catch(() => !ctrl.signal.aborted && setFailed(true));
    return () => ctrl.abort();
  }, [p.showId, open]);

  if (open)
    return (
      <Suspense fallback={<div className="c-card c-skel h-64" />}>
        <SeatMapCard {...p} />
      </Suspense>
    );

  const left = map?.seats.filter((s) => s.state === "available").length ?? 0;
  const w = Math.max(0, ...(map?.seats.map((s) => s.x) ?? [])) + 1;
  const h = Math.max(0, ...(map?.seats.map((s) => s.y) ?? [])) + 1;
  return (
    <div className="c-hall">
      <div className="c-card-h">
        <b>{p.film.title}</b>
        <span>
          {dayLabel(p.show.startsAt, locale)}, {time12(p.show.startsAt)}
        </span>
      </div>
      {map ? (
        <div className="c-mapbox">
          <HallScreen film={p.film} />
          <svg
            viewBox={`0 0 ${w * STEP - GAP} ${h * STEP + CELL / 2}`}
            style={{ maxWidth: w * 22 }}
            role="img"
            aria-label={fill(t.mx.seatsLeft, { n: left })}
          >
            {map.seats.map((s) => (
              <g
                key={s.id}
                className="c-seat"
                data-cat={s.category}
                data-state={
                  s.mine || p.suggested.includes(s.label)
                    ? "mine"
                    : s.state === "available"
                      ? undefined
                      : "taken"
                }
              >
                <path className="s" d={seatPath(s.x * STEP, s.y * STEP + bend(s.x, w))} />
              </g>
            ))}
          </svg>
        </div>
      ) : failed ? (
        <p className="c-sub">{t.errorGeneric}</p>
      ) : (
        <div className="c-skel h-24" />
      )}
      <div className="c-map-foot">
        <span>{map ? fill(t.mx.seatsLeft, { n: left }) : "\u00a0"}</span>
        <button
          type="button"
          className="c-ghost"
          disabled={!live}
          onClick={() => {
            buzz();
            setOpen(true);
          }}
          onPointerEnter={() => void import("./seat-map")}
        >
          {t.mx.seeMap}
        </button>
      </div>
    </div>
  );
}
