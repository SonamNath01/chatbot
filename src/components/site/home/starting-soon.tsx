"use client";
import Image from "next/image";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Lift } from "@/components/poster/lift";
import { fmt } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { useCity } from "../city";
import { Rail } from "../rail";

export interface SoonShow {
  id: string;
  filmId: string;
  title: string;
  backdrop: string | null;
  startsAt: number;
  time: string;
  tomorrow: boolean;
  cinema: string;
  citySlug: string;
  screen: string;
  occupancy: number;
  fastFilling: boolean;
}

const tick = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};

export function availability(occupancy: number, fastFilling: boolean) {
  return occupancy >= 0.92 ? "low" : fastFilling ? "hot" : "ok";
}
export const TONE = { ok: "text-sage", hot: "text-amber", low: "text-coral" } as const;

/** The next few hours of shows, the chosen city first, each with a live countdown. */
export function StartingSoon({
  shows,
  cities,
  locale,
  t,
}: {
  shows: SoonShow[];
  cities: Record<string, string>;
  locale: string;
  t: SiteMessages["home"];
}) {
  const city = useCity();
  const now = useSyncExternalStore(
    tick,
    () => Math.floor(Date.now() / 30_000) * 30_000,
    () => 0,
  );
  const seen = new Set<string>();
  const list = shows
    .filter((s) => !now || s.startsAt > now)
    .sort(
      (a, b) =>
        Number(b.citySlug === city) - Number(a.citySlug === city) || a.startsAt - b.startsAt,
    )
    .filter((s) => !seen.has(s.filmId) && seen.add(s.filmId))
    .slice(0, 8);
  const labels = { ok: t.available, hot: t.fastFilling, low: t.almostFull };
  return (
    <Rail
      id="starting"
      title={cities[city] ? fmt(t.startingIn, { city: cities[city] }) : t.startingTitle}
      lead={t.startingLead}
      labels={t}
      itemWidth="clamp(268px,27vw,470px)"
    >
      {list.length === 0 && <li className="text-fg-2 py-10">{t.startingEmpty}</li>}
      {list.map((s) => {
        const mins = Math.round((s.startsAt - now) / 60_000);
        const a = availability(s.occupancy, s.fastFilling);
        return (
          <li key={s.id}>
            <Link href={`/${locale}/book/${s.id}`} className="group block rounded-[14px]">
              <Lift className="bg-bg-2 aspect-[16/10] overflow-hidden">
                {s.backdrop && (
                  <Image
                    src={s.backdrop}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 30vw, 80vw"
                    className="rounded-[inherit] object-cover"
                  />
                )}
                <span
                  aria-hidden
                  className="absolute inset-0 rounded-[inherit] bg-[linear-gradient(0deg,rgb(8_8_7/0.92)_0%,rgb(8_8_7/0.4)_46%,rgb(8_8_7/0)_70%)]"
                />
                <span className="text-fg-2 absolute top-3.5 left-3.5 flex items-baseline gap-1.5 rounded-[12px] bg-[rgb(14_13_12/0.66)] px-3 py-[7px] text-[13px] tabular-nums backdrop-blur-[16px]">
                  {!now || s.tomorrow || mins >= 180 ? (
                    <b className="text-fg text-[17px] font-[680]">
                      {s.tomorrow && `${t.tomorrow} `}
                      {s.time}
                    </b>
                  ) : (
                    <b className="text-fg text-[17px] font-[680]">
                      {mins < 60
                        ? fmt(t.inMin, { m: Math.max(1, mins) })
                        : fmt(t.inHours, { h: Math.floor(mins / 60), m: mins % 60 })}
                    </b>
                  )}
                </span>
                <span className="absolute inset-x-[18px] bottom-4">
                  <span className="mb-1 block truncate text-[clamp(17px,1.3vw,21px)] font-[680] tracking-[-0.015em] [font-stretch:110%]">
                    {s.title}
                  </span>
                  <span className="text-fg-2 flex justify-between gap-2.5 text-[14px]">
                    <span className="truncate tabular-nums">
                      {s.time} · {s.cinema}
                    </span>
                    <span
                      className={`${TONE[a]} inline-flex shrink-0 items-center gap-1.5 font-[560]`}
                    >
                      <i aria-hidden className="size-[7px] rounded-full bg-current" />
                      {labels[a]}
                    </span>
                  </span>
                </span>
              </Lift>
            </Link>
          </li>
        );
      })}
    </Rail>
  );
}
