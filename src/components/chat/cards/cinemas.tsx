"use client";

import type { CardCinema } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill } from "../format";
import { ArrowIcon } from "../icons";
import { Copy } from "./primitives";

const CITIES = [
  { name: { en: "Rajkot", hi: "राजकोट", gu: "રાજકોટ" }, lat: 22.3039, lng: 70.8022 },
  { name: { en: "Ahmedabad", hi: "अहमदाबाद", gu: "અમદાવાદ" }, lat: 23.0225, lng: 72.5714 },
  { name: { en: "Vadodara", hi: "वडोदरा", gu: "વડોદરા" }, lat: 22.3072, lng: 73.1812 },
  { name: { en: "Surat", hi: "सूरत", gu: "સુરત" }, lat: 21.1702, lng: 72.8311 },
];
const B = { minLat: 20.7, maxLat: 23.6, minLng: 70.2, maxLng: 73.7 };
const project = (lat: number, lng: number) => ({
  x: ((lng - B.minLng) / (B.maxLng - B.minLng)) * 190 + 10,
  y: ((B.maxLat - lat) / (B.maxLat - B.minLat)) * 96 + 14,
});

/** Our four cities, with a lamp lit at each cinema in the answer. */
function MiniMap({ cinemas }: { cinemas: CardCinema[] }) {
  const { locale } = useChatCtx();
  const near = (c: (typeof CITIES)[number]) =>
    cinemas.some((x) => Math.hypot(c.lat - x.lat, c.lng - x.lng) < 0.5);
  const at = CITIES.map((c) => ({ c, on: near(c), ...project(c.lat, c.lng) }));
  return (
    <svg
      viewBox="0 0 240 118"
      className="c-map"
      role="img"
      aria-label={cinemas.map((c) => `${c.name}, ${c.city}`).join("; ")}
    >
      <polyline points={at.map((p) => `${p.x},${p.y}`).join(" ")} className="road" />
      {at.map(({ c, on, x, y }) => (
        <g key={c.name.en}>
          <circle
            cx={x}
            cy={y}
            r={on ? 11 : 2}
            className={on ? "halo" : undefined}
            fill="#8a8884"
          />
          <text x={x + 9} y={y - 7} fontSize="8" data-on={on ? "" : undefined}>
            {c.name[locale]}
          </text>
        </g>
      ))}
      {cinemas.map((c) => {
        const p = project(c.lat, c.lng);
        return (
          <g key={c.id}>
            <circle cx={p.x} cy={p.y} r="8" className="halo" />
            <circle cx={p.x} cy={p.y} r="2.6" className="lamp" />
          </g>
        );
      })}
    </svg>
  );
}

export function CinemasCard({ cinemas }: { cinemas: CardCinema[] }) {
  const { t, chat, live } = useChatCtx();
  return (
    <div>
      <MiniMap cinemas={cinemas} />
      {cinemas.map((c) => (
        <div key={c.id} className="c-cine">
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
      ))}
    </div>
  );
}
