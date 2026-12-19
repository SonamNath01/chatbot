"use client";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  href: string;
  title: string;
  name: string;
  citySlug: string;
  sub: string;
  image?: string | null;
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

/** Date → cinema → time. Each time carries a live bar of how full the hall is; refreshes while visible. */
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

  const rows = day?.cinemas ?? [];
  const near = city ? rows.filter((c) => c.citySlug === city) : rows;
  const far = city ? rows.filter((c) => c.citySlug !== city) : [];
  let n = 0;
  const row = (c: MatrixCinema) => {
    const i = n++;
    return (
      <li
        key={c.id}
        style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}
        className="animate-rise grid gap-x-10 gap-y-3.5 py-6 shadow-[0_-1px_0_var(--color-line)] md:grid-cols-[minmax(220px,320px)_1fr]"
      >
        <div className="flex items-start gap-4">
          {c.image && (
            <Link
              href={c.href}
              className="bg-bg-2 relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-[8px] md:w-16"
              tabIndex={-1}
              aria-hidden
            >
              <Image src={c.image} alt="" fill sizes="64px" className="object-cover" />
            </Link>
          )}
          <div className="min-w-0">
            <Link
              href={c.href}
              className="hover:text-fg-2 text-[18px] leading-snug font-[660] [font-stretch:108%] transition-colors"
            >
              {c.title}
            </Link>
            <p className="text-fg-2 mt-1 text-[14px]">
              {c.name} · {c.sub}
            </p>
          </div>
        </div>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(102px,1fr))] gap-2 md:flex md:flex-wrap md:gap-2.5">
          {c.shows.map((s) => (
            <li key={s.id} className="flex">
              <ShowtimeChip
                href={`/${locale}/book/${s.id}`}
                time={s.time}
                meridiem={s.meridiem}
                format={s.screen === s.format ? s.screen : `${s.format} · ${s.screen}`}
                occupancy={s.occupancy}
                soldOut={s.soldOut}
                fastFilling={s.fastFilling}
                soldOutLabel={t.film.housefull}
                fastLabel={t.film.fastFilling}
                delay={Math.min(i, 8) * 60 + 200}
                label={`${c.title}, ${s.time} ${s.meridiem}, ${s.format}, ${s.screen}, ${s.soldOut ? t.film.housefull : fmt(t.film.seatsLeft, { n: s.seatsLeft })}, ${s.price}`}
              />
            </li>
          ))}
        </ul>
      </li>
    );
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
        {title}
        <div className="text-fg-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]">
          <span className="text-sage inline-flex items-center gap-[7px]">
            <i aria-hidden className="size-[7px] rounded-full bg-current" />
            <span className="text-fg-2">{t.film.available}</span>
          </span>
          <span className="text-amber inline-flex items-center gap-[7px]">
            <i aria-hidden className="size-[7px] rounded-full bg-current" />
            <span className="text-fg-2">{t.film.fastFilling}</span>
          </span>
          <span className="inline-flex items-center gap-[7px]">
            <i aria-hidden className="bg-sage animate-fast-fill size-[7px] rounded-full" />
            {fmt(t.film.updated, { time: updated })}
          </span>
        </div>
      </div>
      <div
        role="tablist"
        aria-label={t.film.showtimes}
        className="no-scrollbar -mx-[var(--gutter)] mb-7 flex gap-2.5 overflow-x-auto px-[var(--gutter)] py-1"
      >
        {days.map((d) => {
          const on = d.key === sel;
          return (
            <button
              key={d.key}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={`${d.dow} ${d.day} ${d.month}`}
              onClick={() => setSel(d.key)}
              className={cn(
                "grid h-[82px] w-[72px] shrink-0 place-items-center content-center gap-0.5 rounded-[18px] transition-[background-color,color,transform,opacity] duration-300 active:scale-[0.94]",
                on ? "bg-fg text-bg" : "bg-fg/6 rim hover:bg-fg/12",
                !d.cinemas.length && !on && "opacity-45",
              )}
            >
              <small className={cn("text-[13px] font-[560]", on ? "text-bg/65" : "text-fg-2")}>
                {d.dow}
              </small>
              <b className="text-[26px] leading-none font-[720] tracking-[-0.02em] [font-stretch:115%] tabular-nums">
                {d.day}
              </b>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={sel}
          role="tabpanel"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: still ? 0.12 : 0.25, ease: ease.out }}
        >
          {rows.length === 0 ? (
            <EmptyState art="seats" title={t.film.noShows} body={t.film.noShowsBody} />
          ) : (
            <>
              {near.length > 0 && <ul>{near.map(row)}</ul>}
              {far.length > 0 && (
                <>
                  <p className="text-fg-3 mt-8 mb-1.5 text-[14px] font-[600]">
                    {t.film.otherCities}
                  </p>
                  <ul>{far.map(row)}</ul>
                </>
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
