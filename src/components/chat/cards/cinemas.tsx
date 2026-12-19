"use client";

import type { CardCinema } from "@/lib/types";
import { useChatCtx } from "../context";
import { ArrowIcon } from "../icons";
import { CardShell } from "./primitives";

const CITIES = [
  { name: "Ahmedabad", lat: 23.0225, lng: 72.5714 },
  { name: "Surat", lat: 21.1702, lng: 72.8311 },
  { name: "Vadodara", lat: 22.3072, lng: 73.1812 },
  { name: "Rajkot", lat: 22.3039, lng: 70.8022 },
];
const B = { minLat: 20.7, maxLat: 23.6, minLng: 70.2, maxLng: 73.7 };
const project = (lat: number, lng: number) => ({ x: ((lng - B.minLng) / (B.maxLng - B.minLng)) * 220 + 10, y: ((B.maxLat - lat) / (B.maxLat - B.minLat)) * 110 + 10 });

/** An abstract, original "route map" of our four cities with the cinema marked. */
function MiniMap({ cinema }: { cinema: CardCinema }) {
  const here = project(cinema.lat, cinema.lng);
  return (
    <svg viewBox="0 0 240 130" className="h-[110px] w-full bg-paper-2" role="img" aria-label={`${cinema.name}, ${cinema.city}`}>
      <defs>
        <pattern id="ivl-grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0H0V12" fill="none" stroke="var(--color-rule)" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect width="240" height="130" fill="url(#ivl-grid)" />
      <polyline points={CITIES.map((c) => { const p = project(c.lat, c.lng); return `${p.x},${p.y}`; }).join(" ")} fill="none" stroke="var(--color-rule-strong)" strokeDasharray="2 3" />
      {CITIES.map((c) => {
        const p = project(c.lat, c.lng);
        const active = c.name === cinema.city;
        return (
          <g key={c.name}>
            <circle cx={p.x} cy={p.y} r={active ? 0 : 2.5} fill="var(--color-ink-3)" />
            <text x={p.x + 6} y={p.y - 5} fontSize="8" fontFamily="var(--font-mono)" fill={active ? "var(--color-ink)" : "var(--color-ink-3)"} letterSpacing="0.6">
              {c.name.toUpperCase()}
            </text>
          </g>
        );
      })}
      <circle cx={here.x} cy={here.y} r="9" fill="none" stroke="var(--color-exit)" strokeOpacity="0.35" />
      <circle cx={here.x} cy={here.y} r="4" fill="var(--color-exit)" />
    </svg>
  );
}

export function CinemasCard({ cinemas }: { cinemas: CardCinema[] }) {
  const { t, chat, live } = useChatCtx();
  return (
    <div className="space-y-3">
      {cinemas.map((c) => (
        <CardShell key={c.id} label={<><span>{c.city}</span><span>Interval</span></>}>
          <MiniMap cinema={c} />
          <div className="space-y-2 px-3.5 py-3">
            <p className="font-display text-[20px] leading-tight">{c.name}</p>
            <p className="text-[13px] text-ink-2">{c.address}</p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!live || chat.busy}
                onClick={() => chat.send({ message: `Shows at ${c.name}`, display: `${t.seeShows} · ${c.name}`, action: { type: "select_cinema", payload: { cinemaId: c.id, slug: c.slug } } })}
                className="h-9 rounded-xs bg-ink px-3 text-[13px] font-medium text-paper hover:bg-ink-2 disabled:opacity-45"
              >
                {t.seeShows}
              </button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xs border border-rule-strong px-3 text-[13px] hover:border-ink"
              >
                {t.directions} <ArrowIcon width={14} height={14} />
              </a>
            </div>
          </div>
        </CardShell>
      ))}
    </div>
  );
}
