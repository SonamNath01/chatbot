"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { hallFromLayout, Stage, useWorldStatus } from "@/components/world";
import { haversineKm, type LatLng } from "@/lib/catalog/geo";
import { fmt } from "@/lib/i18n";
import type { ScreenLayout } from "@/lib/types";
import type { SiteMessages } from "@/messages/site";
import { useCity } from "./city";
import { HallShape } from "./hall-plan";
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
  citySlug: string;
  href: string;
  address: string;
  meta: string;
  features: string;
  halls: { id: string; name: string; capacity: number; layout: ScreenLayout }[];
  film: string | null;
}

type Loc = { state: "idle" | "locating" | "denied" } | { state: "on"; at: LatLng };

/**
 * Every hall of every cinema, drawn at one scale; pointing at a cinema opens its biggest hall behind the
 * page. Nearest first once the browser shares its location: distance is straight-line (haversine) and
 * nothing leaves the device.
 */
export function CinemaFinder({
  cinemas,
  title,
  lead,
  yourCity,
  t,
}: {
  cinemas: FinderCinema[];
  title: string;
  lead: string;
  yourCity: string;
  t: SiteMessages["more"]["cinemas"];
}) {
  const city = useCity();
  const { ready, supported } = useWorldStatus();
  const [view, setView] = useState<"list" | "map">("list");
  const [loc, setLoc] = useState<Loc>({ state: "idle" });
  const [focus, setFocus] = useState<string | null>(null);
  const km = (c: LatLng) => (loc.state === "on" ? haversineKm(loc.at, c) : null);
  const sorted = [...cinemas].sort((a, b) => (km(a) ?? 0) - (km(b) ?? 0));
  const nearest = loc.state === "on" ? sorted[0]?.slug : null;
  const shown =
    cinemas.find((c) => c.slug === (focus ?? nearest)) ??
    cinemas.find((c) => c.citySlug === city) ??
    cinemas[0];
  const big = shown && [...shown.halls].sort((a, b) => b.capacity - a.capacity)[0];
  const hall = useMemo(() => big && hallFromLayout(big.id, big.layout, 0.35), [big]);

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
    <Stage
      view="house"
      hall={hall}
      film={shown?.film}
      house={0.35}
      frame={{ x: 0.8, y: 0.4, zoom: 0.52 }}
      phone={{ y: 0.21, zoom: 0.96 }}
      className="gutter relative isolate min-h-[100svh] pt-[clamp(104px,15vh,170px)] pb-[clamp(72px,9vw,140px)] data-ready:max-md:pt-[40svh]"
      data-ready={ready || undefined}
    >
      {shown?.film && !ready && (
        <div
          aria-hidden
          data-now={!supported || undefined}
          className="hero-fallback screen-edge absolute end-[var(--gutter)] top-[17svh] -z-10 hidden aspect-[1.85] w-[36vw] lg:block"
        >
          <Image
            key={shown.film}
            src={shown.film}
            alt=""
            fill
            sizes="36vw"
            className="animate-fade object-cover"
          />
        </div>
      )}
      {ready && (
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_18svh,rgb(10_10_9/0.86)_50svh)] md:bg-[linear-gradient(90deg,rgb(10_10_9/0.93)_30%,rgb(10_10_9/0.86)_57%,transparent_76%)]"
        />
      )}
      <h1 className="unsqueeze font-display text-display-xl">{title}</h1>
      <p className="text-fg-2 mt-4 max-w-[46ch] text-[17px]">{lead}</p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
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
        <ul className="mt-6 border-b border-[var(--color-line)] [--seat:2.9px] md:[--seat:3.300px] lg:max-w-[min(58vw,1080px)] 2xl:[--seat:4.4px]">
          {sorted.map((c) => (
            <li key={c.slug} className="border-t border-[var(--color-line)]">
              <Link
                href={c.href}
                onMouseEnter={() => setFocus(c.slug)}
                onFocus={() => setFocus(c.slug)}
                className="group grid gap-x-10 gap-y-5 py-6 md:grid-cols-[minmax(230px,0.72fr)_1fr] md:items-end"
              >
                <span className="block">
                  <span className="text-fg-2 flex flex-wrap items-center gap-x-2.5 text-[14.5px] font-[560]">
                    {c.city}
                    {away(c) ? (
                      <span className={c.slug === nearest ? "text-amber" : undefined}>
                        {c.slug === nearest && `${t.nearest} · `}
                        {away(c)}
                      </span>
                    ) : (
                      city === c.citySlug && <span className="text-amber">{yourCity}</span>
                    )}
                  </span>
                  <span className="mt-1 flex items-center gap-3 text-[clamp(27px,2.7vw,46px)] leading-none font-[760] tracking-[-0.025em] [font-stretch:116%]">
                    {c.name}
                    <Icon
                      name="arrow"
                      className="size-[0.7em] shrink-0 -translate-x-2 opacity-0 transition-[opacity,transform] duration-500 ease-[var(--ease-out)] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                    />
                  </span>
                  <span className="text-fg-2 mt-3 block text-[14.5px]">{c.address}</span>
                </span>
                <span className="block min-w-0">
                  <span
                    className={cn(
                      "flex flex-wrap items-end gap-x-4 gap-y-3 transition-colors duration-500",
                      shown?.slug === c.slug ? "text-amber" : "text-fg-2",
                    )}
                  >
                    {c.halls.map((h) => (
                      <HallShape key={h.id} layout={h.layout} />
                    ))}
                  </span>
                  <span className="mt-3 block text-[14.5px] font-[600]">{c.meta}</span>
                  <span className="text-fg-2 mt-0.5 block text-[13.5px]">{c.features}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 grid gap-6 lg:max-w-[min(58vw,1080px)] lg:grid-cols-[1.3fr_1fr]">
          <figure className="bg-bg/70 relative">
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
                  <text y="28" textAnchor="middle" className="fill-sage text-[13px] font-[650]">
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
          <ol className="content-start">
            {sorted.map((c) => (
              <li key={c.slug}>
                <Link
                  href={c.href}
                  onMouseEnter={() => setFocus(c.slug)}
                  onFocus={() => setFocus(c.slug)}
                  className={cn(
                    "flex items-center justify-between gap-3 border-t border-[var(--color-line)] py-4 transition-colors",
                    focus === c.slug && "text-amber",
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
    </Stage>
  );
}
