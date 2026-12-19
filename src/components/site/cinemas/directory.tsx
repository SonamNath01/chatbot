"use client";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { GujaratMap, type MapPin } from "../gujarat-map";

export interface DirectoryCinema extends MapPin {
  name: string;
  address: string;
  stats: string;
  formats: string[];
  amenities: string[];
  directions: string;
}

export function CinemaDirectory({
  cinemas,
  locale,
  mapLabel,
  regions,
  view,
  directions,
}: {
  cinemas: DirectoryCinema[];
  locale: string;
  mapLabel: string;
  regions: string[];
  view: string;
  directions: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="grid gap-12 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <div className="border-rule bg-paper border p-4 md:p-8 lg:sticky lg:top-24">
          <GujaratMap
            pins={cinemas}
            active={active}
            label={mapLabel}
            regions={regions}
            onPin={setActive}
          />
        </div>
      </div>
      <ol className="border-ink border-t lg:col-span-6">
        {cinemas.map((c, i) => (
          <li
            key={c.slug}
            onPointerEnter={() => setActive(c.slug)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(c.slug)}
            onBlur={() => setActive(null)}
            className={cn(
              "border-rule border-b py-8 transition-colors",
              active === c.slug && "bg-paper-2/60",
            )}
          >
            <div className="flex items-baseline justify-between gap-4">
              <p className="micro text-exit tabular">
                {String(i + 1).padStart(2, "0")} · {c.code}
              </p>
              <p className="micro text-ink-3 tabular">{c.stats}</p>
            </div>
            <h2 className="font-display text-display-m mt-3">
              <Link
                href={`/${locale}/cinemas/${c.slug}`}
                className="underline decoration-transparent decoration-1 underline-offset-[6px] hover:decoration-current"
              >
                {c.label}
              </Link>
            </h2>
            <p className="text-ink-2 mt-1">{c.name}</p>
            <p className="text-ink-3 mt-1 text-sm">{c.address}</p>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {c.formats.map((f) => (
                <li key={f} className="micro bg-ink text-paper rounded-xs px-2 py-1">
                  {f}
                </li>
              ))}
              {c.amenities.map((a) => (
                <li
                  key={a}
                  className="micro border-rule-strong text-ink-2 rounded-xs border px-2 py-1"
                >
                  {a}
                </li>
              ))}
            </ul>
            <div className="mt-5 flex gap-6">
              <Link
                href={`/${locale}/cinemas/${c.slug}`}
                className="micro decoration-rule-strong hover:decoration-exit underline underline-offset-4"
              >
                {view} →
              </Link>
              <a
                href={c.directions}
                target="_blank"
                rel="noopener noreferrer"
                className="micro decoration-rule-strong hover:decoration-exit underline underline-offset-4"
              >
                {directions} ↗
              </a>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
