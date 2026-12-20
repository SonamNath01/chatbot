"use client";

import type { CardCinema } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill } from "../format";
import { ArrowIcon } from "../icons";
import { Copy } from "./primitives";

const CITIES = [
  { name: { en: "Ahmedabad", hi: "अहमदाबाद", gu: "અમદાવાદ" }, lat: 23.0225, lng: 72.5714 },
  { name: { en: "Surat", hi: "सूरत", gu: "સુરત" }, lat: 21.1702, lng: 72.8311 },
  { name: { en: "Vadodara", hi: "वडोदरा", gu: "વડોદરા" }, lat: 22.3072, lng: 73.1812 },
  { name: { en: "Rajkot", hi: "राजकोट", gu: "રાજકોટ" }, lat: 22.3039, lng: 70.8022 },
];
const B = { minLat: 20.7, maxLat: 23.6, minLng: 70.2, maxLng: 73.7 };
const project = (lat: number, lng: number) => ({
  x: ((lng - B.minLng) / (B.maxLng - B.minLng)) * 220 + 10,
  y: ((B.maxLat - lat) / (B.maxLat - B.minLat)) * 110 + 10,
});

/** An abstract map of our four cities with the cinema marked. */
function MiniMap({ cinema }: { cinema: CardCinema }) {
  const { locale } = useChatCtx();
  const here = project(cinema.lat, cinema.lng);
  const near = (c: (typeof CITIES)[number]) => Math.hypot(c.lat - cinema.lat, c.lng - cinema.lng);
  const home = CITIES.reduce((a, c) => (near(c) < near(a) ? c : a));
  return (
    <svg viewBox="0 0 240 130" role="img" aria-label={`${cinema.name}, ${cinema.city}`}>
      <polyline
        points={CITIES.map((c) => {
          const p = project(c.lat, c.lng);
          return `${p.x},${p.y}`;
        }).join(" ")}
        fill="none"
        style={{ stroke: "rgb(var(--c-ink) / 0.18)" }}
        strokeDasharray="2 4"
        strokeLinecap="round"
      />
      {CITIES.map((c) => {
        const p = project(c.lat, c.lng);
        const active = c === home;
        return (
          <g key={c.name.en}>
            {active ? null : (
              <circle cx={p.x} cy={p.y} r={2.5} style={{ fill: "rgb(var(--c-ink) / 0.4)" }} />
            )}
            <text
              x={p.x + 7}
              y={p.y - 6}
              fontSize="9"
              fontWeight={active ? 650 : 500}
              style={{ fill: active ? "var(--c-fg)" : "rgb(var(--c-ink) / 0.5)" }}
            >
              {c.name[locale]}
            </text>
          </g>
        );
      })}
      <circle cx={here.x} cy={here.y} r="10" fill="#f3b65b" fillOpacity="0.18" />
      <circle cx={here.x} cy={here.y} r="4.5" fill="#f3b65b" />
    </svg>
  );
}

export function CinemasCard({ cinemas }: { cinemas: CardCinema[] }) {
  const { t, chat, live } = useChatCtx();
  return (
    <div className="grid gap-2.5">
      {cinemas.map((c) => (
        <div key={c.id} className="c-card c-cine">
          <MiniMap cinema={c} />
          <div className="in">
            <p className="c-title">{c.name}</p>
            <p className="c-sub">
              <Copy
                value={`${c.name}, ${c.address}, ${c.city}`}
                label={fill(t.mx.copyWhat, { what: t.mx.address })}
              >
                {c.address} · {c.city}
              </Copy>
            </p>
            <div className="c-row-btns">
              <button
                type="button"
                className="c-mini"
                disabled={!live || chat.busy}
                onClick={() =>
                  chat.send({
                    message: `Shows at ${c.name}`,
                    display: `${t.seeShows} · ${c.name}`,
                    action: { type: "select_cinema", payload: { cinemaId: c.id, slug: c.slug } },
                  })
                }
              >
                {t.seeShows}
              </button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}
                target="_blank"
                rel="noreferrer"
                className="c-ghost"
              >
                {t.directions} <ArrowIcon />
              </a>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
