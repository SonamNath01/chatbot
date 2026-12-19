"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, ViewTransition } from "react";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ShowtimeChip } from "@/components/ui/showtime-chip";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { fmt } from "@/lib/i18n";
import { ease } from "@/lib/motion";
import type { SiteMessages } from "@/messages/site";
import { useCity } from "../city";

export interface MatrixShow {
  id: string;
  time: string;
  meridiem: string;
  format: string;
  language: string;
  screen: string;
  occupancy: number;
  soldOut: boolean;
  fastFilling: boolean;
  price: string;
  seatsLeft: number;
}
export interface MatrixCinema {
  id: string;
  slug: string;
  name: string;
  city: string;
  citySlug: string;
  sub: string;
  shows: MatrixShow[];
}
export interface MatrixDay {
  key: string;
  dow: string;
  day: string;
  month: string;
  cinemas: MatrixCinema[];
}

const REFRESH_MS = 45_000;

/** Date → cinema → time, with the occupancy bar on every chip. Refreshes itself while visible. */
export function ShowtimesMatrix({
  days,
  t,
  locale,
  updated,
  title,
}: {
  days: MatrixDay[];
  t: SiteMessages;
  locale: string;
  updated: string;
  title?: React.ReactNode;
}) {
  const [sel, setSel] = useState(() => days.find((d) => d.cinemas.length)?.key ?? days[0]?.key);
  const city = useCity();
  const still = useStillCut();
  const router = useRouter();
  const day = days.find((d) => d.key === sel) ?? days[0];

  useEffect(() => {
    const id = setInterval(
      () => document.visibilityState === "visible" && router.refresh(),
      REFRESH_MS,
    );
    return () => clearInterval(id);
  }, [router]);

  const cinemas = [...(day?.cinemas ?? [])].sort(
    (a, b) => Number(b.citySlug === city) - Number(a.citySlug === city),
  );
  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        {title}
        <p className="micro text-ink-3 flex items-center gap-2">
          <span aria-hidden className="animate-fast-fill bg-go size-1.5 rounded-full" />
          {fmt(t.film.updated, { time: updated })}
        </p>
      </div>
      <div
        role="tablist"
        aria-label={t.film.showtimes}
        data-lenis-prevent-touch
        className="border-rule -mx-5 mt-8 flex [scrollbar-width:none] overflow-x-auto border-y px-5 md:mx-0 md:px-0"
      >
        {days.map((d) => {
          const on = d.key === sel;
          const empty = !d.cinemas.length;
          return (
            <button
              key={d.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSel(d.key)}
              className={cn(
                "border-rule relative flex min-w-[84px] flex-1 flex-col items-center gap-1 border-r py-4 transition-colors first:border-l last:border-r-0 md:last:border-r",
                on ? "text-ink" : "text-ink-3 hover:bg-paper-2 hover:text-ink",
                empty && "opacity-50",
              )}
            >
              <span className="micro">{d.dow}</span>
              <span className="font-display tabular text-[32px] leading-none">{d.day}</span>
              <span className="micro">{d.month}</span>
              {on && (
                <motion.span
                  layoutId="day-mark"
                  aria-hidden
                  className="bg-exit absolute inset-x-0 -bottom-px h-[3px]"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={sel}
          role="tabpanel"
          initial={{ opacity: 0, y: still ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: still ? 0.12 : 0.3, ease: ease.out }}
        >
          {cinemas.length === 0 ? (
            <EmptyState art="seats" title={t.film.noShows} body={t.film.noShowsBody} />
          ) : (
            <ul>
              {cinemas.map((c, i) => (
                <li
                  key={c.id}
                  className="border-rule grid gap-4 border-b py-7 md:grid-cols-12 md:gap-8"
                >
                  <div className="md:col-span-4">
                    {city && c.citySlug === city && i === 0 && (
                      <p className="micro text-exit mb-2">{t.film.yourCity}</p>
                    )}
                    <Link
                      href={`/${locale}/cinemas/${c.slug}`}
                      className="font-display text-[28px] leading-tight underline decoration-transparent decoration-1 underline-offset-4 hover:decoration-current"
                    >
                      {c.city}
                    </Link>
                    <p className="text-ink-2 mt-1">{c.name}</p>
                    <p className="micro text-ink-3 mt-2">{c.sub}</p>
                  </div>
                  <ul className="flex flex-wrap content-start gap-2.5 md:col-span-8">
                    {c.shows.map((s) => (
                      <li key={s.id}>
                        <ViewTransition name={`showtime-${s.id}`} share="morph" default="none">
                          <ShowtimeChip
                            href={`/${locale}/book/${s.id}`}
                            time={s.time}
                            meridiem={s.meridiem}
                            format={`${s.format} · ${s.screen}`}
                            occupancy={s.occupancy}
                            soldOut={s.soldOut}
                            fastFilling={s.fastFilling}
                            price={s.price}
                            soldOutLabel={t.film.housefull}
                            fastLabel={t.film.fastFilling}
                            label={`${c.city}, ${s.time} ${s.meridiem}, ${s.format}, ${s.screen}, ${s.soldOut ? t.film.housefull : fmt(t.film.seatsLeft, { n: s.seatsLeft })}, ${s.price}`}
                          />
                        </ViewTransition>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
