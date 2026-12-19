"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import type { CardFilm, CardShow, SeatMapData } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, time12 } from "../format";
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
  const xs = map?.seats.map((s) => s.x) ?? [0];
  const ys = map?.seats.map((s) => s.y) ?? [0];
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const w = Math.max(...xs) - minX + 1;
  const h = Math.max(...ys) - minY + 1;
  return (
    <div className="c-card c-preview">
      <div className="c-card-h">
        <b>{p.film.title}</b>
        <span>
          {dayLabel(p.show.startsAt, locale)}, {time12(p.show.startsAt)}
        </span>
      </div>
      {map ? (
        <svg
          viewBox={`-1 -2 ${w + 2} ${h + 3}`}
          className="c-mini-map"
          role="img"
          aria-label={fill(t.mx.seatsLeft, { n: left })}
        >
          <path d={`M${w * 0.2} -1.2 Q${w / 2} -2 ${w * 0.8} -1.2`} className="scr" />
          {map.seats.map((s) => (
            <circle
              key={s.id}
              cx={s.x - minX + 0.5}
              cy={s.y - minY + 0.5}
              r={0.36}
              data-s={s.mine || p.suggested.includes(s.label) ? "mine" : s.state}
            />
          ))}
        </svg>
      ) : failed ? (
        <p className="c-sub">{t.errorGeneric}</p>
      ) : (
        <div className="c-skel h-24" />
      )}
      <div className="c-map-foot">
        <span>{map ? fill(t.mx.seatsLeft, { n: left }) : "\u00a0"}</span>
        <button
          type="button"
          className="c-mini"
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
