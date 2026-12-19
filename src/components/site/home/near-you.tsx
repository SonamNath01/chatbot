"use client";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { fmt } from "@/lib/i18n";
import { spring } from "@/lib/motion";
import type { SiteMessages } from "@/messages/site";
import { setCity, useCity } from "../city";
import { GujaratMap, type MapPin } from "../gujarat-map";

export interface NearCinema extends MapPin {
  name: string;
  city: string;
  citySlug: string;
  address: string;
  amenities: string[];
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

export function NearYou({
  cinemas,
  cities,
  t,
  locale,
  mapLabel,
  regions,
}: {
  cinemas: NearCinema[];
  cities: { slug: string; name: string }[];
  t: SiteMessages["home"];
  locale: string;
  mapLabel: string;
  regions: string[];
}) {
  const city = useCity();
  const still = useStillCut();
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geo, setGeo] = useState<"idle" | "locating" | "denied">("idle");
  const [hover, setHover] = useState<string | null>(null);

  const locate = () => {
    if (!navigator.geolocation) return setGeo("denied");
    setGeo("locating");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGeo("idle");
      },
      () => setGeo("denied"),
      { timeout: 8000, maximumAge: 600000 },
    );
  };

  const rows = cinemas
    .map((c) => ({ ...c, d: pos ? km(pos, c) : null }))
    .sort((a, b) =>
      a.d != null && b.d != null
        ? a.d - b.d
        : Number(b.citySlug === city) - Number(a.citySlug === city),
    );
  const first = rows[0]?.slug;

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <h2 className="font-display text-display-l">{t.nearTitle}</h2>
        <p className="text-ink-2 mt-4 max-w-md">{t.nearLead}</p>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={locate}
            state={geo === "locating" ? "loading" : "idle"}
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-4">
              <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="8" cy="8" r="1.6" fill="currentColor" />
              <path d="M8 0v3M8 13v3M0 8h3M13 8h3" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            {t.useLocation}
          </Button>
          {cities.map((c) => (
            <button
              key={c.slug}
              type="button"
              aria-pressed={city === c.slug && !pos}
              onClick={() => {
                setPos(null);
                setCity(c.slug);
              }}
              className={cn(
                "h-11 rounded-xs border px-3.5 text-[15px] transition-colors",
                city === c.slug && !pos
                  ? "border-ink bg-ink text-paper"
                  : "border-rule-strong hover:border-ink",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
        <p role="status" className="text-ink-3 mt-3 min-h-5 text-sm">
          {geo === "locating" ? t.locating : geo === "denied" ? t.locationDenied : ""}
        </p>
        <div className="mt-6 hidden max-w-md lg:block">
          <GujaratMap
            pins={cinemas}
            active={hover ?? (pos || city ? first : null)}
            label={mapLabel}
            regions={regions}
            onPin={setHover}
          />
        </div>
      </div>
      <LayoutGroup>
        <ol className="border-rule border-t lg:col-span-7">
          <AnimatePresence initial={false}>
            {rows.map((c, n) => (
              <motion.li
                key={c.slug}
                layout={!still}
                transition={spring.panel}
                className="border-rule border-b"
                onPointerEnter={() => setHover(c.slug)}
                onPointerLeave={() => setHover(null)}
              >
                <Link
                  href={`/${locale}/cinemas/${c.slug}`}
                  className="group grid grid-cols-[auto_1fr_auto] items-baseline gap-x-5 gap-y-1 py-6"
                >
                  <span className="micro text-ink-3 tabular">{String(n + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="flex flex-wrap items-baseline gap-x-3">
                      <span className="font-display text-[30px] leading-tight underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-current">
                        {c.city}
                      </span>
                      <span className="text-ink-2">{c.name}</span>
                    </span>
                    <span className="text-ink-3 mt-1 block text-sm">{c.address}</span>
                    <span className="micro text-ink-2 mt-3 flex flex-wrap gap-x-3 gap-y-1">
                      {c.amenities.slice(0, 3).map((a) => (
                        <span key={a}>{a}</span>
                      ))}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-2 text-right">
                    {c.d != null && (
                      <span className="tabular text-exit font-mono text-sm">
                        {fmt(t.away, { km: c.d < 10 ? c.d.toFixed(1) : Math.round(c.d) })}
                      </span>
                    )}
                    <span className="micro text-ink-2 flex items-center gap-1.5 transition-transform group-hover:translate-x-1">
                      <span className="hidden sm:inline">{t.seeShowtimes}</span>
                      <svg aria-hidden viewBox="0 0 16 16" className="size-3">
                        <path
                          d="M3 8h9M8.5 4l4 4-4 4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                        />
                      </svg>
                    </span>
                  </span>
                </Link>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      </LayoutGroup>
    </div>
  );
}
