"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { haversineKm, type LatLng } from "@/lib/catalog/geo";
import { fmt } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "./icons";

const OUTLINE: [number, number][] = [
  [68.75, 23.83],
  [68.7, 24.05],
  [69.3, 24.3],
  [70.0, 24.32],
  [70.6, 24.42],
  [71.1, 24.62],
  [71.9, 24.55],
  [72.6, 24.5],
  [72.95, 24.3],
  [73.4, 23.95],
  [73.7, 23.5],
  [74.3, 23.3],
  [74.15, 22.8],
  [74.0, 22.3],
  [73.8, 21.9],
  [74.1, 21.5],
  [73.9, 21.1],
  [73.6, 20.8],
  [73.5, 20.4],
  [72.95, 20.15],
  [72.75, 20.2],
  [72.88, 20.6],
  [72.9, 20.95],
  [72.83, 21.17],
  [72.63, 21.12],
  [72.55, 21.7],
  [72.75, 22.05],
  [72.62, 22.32],
  [72.35, 22.3],
  [72.15, 21.77],
  [72.2, 21.4],
  [71.75, 21.08],
  [70.98, 20.71],
  [70.37, 20.9],
  [69.6, 21.64],
  [68.97, 22.24],
  [69.07, 22.47],
  [69.6, 22.42],
  [70.05, 22.47],
  [70.4, 22.8],
  [70.9, 22.98],
  [70.6, 23.05],
  [70.22, 23.03],
  [69.72, 22.84],
  [69.35, 22.83],
  [68.72, 23.21],
];
const K = Math.cos((22.5 * Math.PI) / 180);
const project = (lng: number, lat: number) => [(lng - 68.4) * K * 100, (24.9 - lat) * 100] as const;
const PATH = `M${OUTLINE.map(([lng, lat]) =>
  project(lng, lat)
    .map((n) => n.toFixed(1))
    .join(" "),
).join("L")}Z`;
const inGujarat = (p: LatLng) => p.lat > 20 && p.lat < 24.8 && p.lng > 68.3 && p.lng < 74.6;

export interface FinderCinema extends LatLng {
  slug: string;
  name: string;
  city: string;
  href: string;
}

type Loc = { state: "idle" | "locating" | "denied" } | { state: "on"; at: LatLng };

/**
 * Cinema list or map, nearest first once the browser shares its location. Distance is
 * straight-line (haversine); nothing leaves the device.
 */
export function CinemaFinder({
  cinemas,
  items,
  t,
}: {
  cinemas: FinderCinema[];
  items: Record<string, React.ReactNode>;
  t: SiteMessages["more"]["cinemas"];
}) {
  const [view, setView] = useState<"list" | "map">("list");
  const [loc, setLoc] = useState<Loc>({ state: "idle" });
  const [focus, setFocus] = useState<string | null>(null);
  const km = (c: LatLng) => (loc.state === "on" ? haversineKm(loc.at, c) : null);
  const sorted = [...cinemas].sort((a, b) => (km(a) ?? 0) - (km(b) ?? 0));
  const nearest = loc.state === "on" ? sorted[0]?.slug : null;

  const locate = () => {
    if (!navigator.geolocation) return setLoc({ state: "denied" });
    setLoc({ state: "locating" });
    navigator.geolocation.getCurrentPosition(
      (p) => setLoc({ state: "on", at: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      () => setLoc({ state: "denied" }),
      { maximumAge: 300_000, timeout: 10_000 },
    );
  };
  const away = (c: LatLng) => {
    const d = km(c);
    return d == null ? null : fmt(t.away, { km: d < 10 ? d.toFixed(1) : Math.round(d) });
  };

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label={t.view} className="bg-fg/6 rim flex rounded-full p-1">
          {(["list", "map"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                "h-10 rounded-full px-5 text-[15px] font-[620] transition-colors",
                view === v ? "bg-fg text-bg" : "text-fg-2 hover:text-fg",
              )}
            >
              {t[v]}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={locate}
          state={loc.state === "locating" ? "loading" : "idle"}
          disabled={loc.state === "on"}
        >
          <Icon name="pin" className="size-[18px]" />
          {loc.state === "locating" ? t.locating : t.useLocation}
        </Button>
        <p role="status" className="text-fg-3 text-[14px]">
          {loc.state === "denied" ? t.denied : ""}
        </p>
      </div>

      {view === "list" ? (
        <ul className="mt-6 grid gap-[clamp(12px,1.2vw,22px)] sm:grid-cols-2 xl:grid-cols-4">
          {sorted.map((c, i) => (
            <li
              key={c.slug}
              className="animate-rise relative flex flex-col"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              {items[c.slug]}
              {away(c) && (
                <span
                  className={cn(
                    "pointer-events-none absolute end-4 top-4 rounded-full px-3 py-1 text-[13px] font-[640]",
                    c.slug === nearest ? "bg-amber text-amber-ink" : "material",
                  )}
                >
                  {c.slug === nearest ? `${t.nearest} · ` : ""}
                  {away(c)}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <figure className="bg-bg-1 rim relative rounded-[22px] p-[clamp(12px,2vw,28px)]">
            <svg viewBox="0 0 560 480" role="img" aria-label={t.mapNote} className="h-auto w-full">
              <path
                d={PATH}
                className="fill-[rgb(244_241_234/0.05)] stroke-[rgb(244_241_234/0.28)]"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              {loc.state === "on" && inGujarat(loc.at) && (
                <g transform={`translate(${project(loc.at.lng, loc.at.lat).join(",")})`}>
                  <circle r="14" className="fill-sage/20" />
                  <circle r="5.5" className="fill-sage stroke-bg" strokeWidth="2" />
                  <text y="-14" textAnchor="middle" className="fill-sage text-[13px] font-[650]">
                    {t.you}
                  </text>
                </g>
              )}
              {cinemas.map((c) => {
                const [x, y] = project(c.lng, c.lat);
                const on = focus === c.slug || c.slug === nearest;
                return (
                  <a
                    key={c.slug}
                    href={c.href}
                    aria-label={`${c.name}, ${c.city}`}
                    onFocus={() => setFocus(c.slug)}
                    onMouseEnter={() => setFocus(c.slug)}
                  >
                    <g
                      transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`}
                      className="cursor-pointer"
                    >
                      <circle
                        r={on ? 13 : 9}
                        className={cn(
                          "transition-all duration-300",
                          on ? "fill-amber/25" : "fill-fg/10",
                        )}
                      />
                      <circle r="5" className={on ? "fill-amber" : "fill-fg"} />
                      <text
                        x="12"
                        y="5"
                        className={cn("text-[15px] font-[650]", on ? "fill-amber" : "fill-fg")}
                      >
                        {c.city}
                      </text>
                    </g>
                  </a>
                );
              })}
            </svg>
            <figcaption className="text-fg-3 mt-3 text-[13px]">{t.mapNote}</figcaption>
          </figure>
          <ol className="grid content-start gap-2">
            {sorted.map((c) => (
              <li key={c.slug}>
                <Link
                  href={c.href}
                  onMouseEnter={() => setFocus(c.slug)}
                  onFocus={() => setFocus(c.slug)}
                  className={cn(
                    "rim flex items-center justify-between gap-3 rounded-[18px] p-4 transition-colors",
                    focus === c.slug ? "bg-bg-2" : "bg-bg-1 hover:bg-bg-2",
                  )}
                >
                  <span>
                    <span className="block text-[16px] font-[650]">{c.name}</span>
                    <span className="text-fg-3 text-[13.5px]">{c.city}</span>
                  </span>
                  <span
                    className={cn(
                      "text-[14px] font-[620] tabular-nums",
                      c.slug === nearest ? "text-amber" : "text-fg-2",
                    )}
                  >
                    {away(c) ?? <Icon name="right" className="size-4 rtl:rotate-180" />}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
