"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { hallCopy } from "@/messages/site/hall";
import { useCity } from "../city";
import "./board.css";

export interface BoardShow {
  id: string;
  /** Minutes from midnight IST; `end` runs past 1440 for late shows. */
  start: number;
  end: number;
  time: string;
  meridiem: string;
  ends: string;
  format: string;
  language: string;
  screen: string;
  occupancy: number;
  soldOut: boolean;
  fastFilling: boolean;
  price: string;
  seatsLeft: number;
  film?: { title: string; still: string | null };
}
export interface BoardPlace {
  id: string;
  href?: string;
  title: string;
  sub: string;
  citySlug: string;
  shows: BoardShow[];
}
export interface BoardDay {
  key: string;
  midnight: number;
  dow: string;
  day: string;
  month: string;
  places: BoardPlace[];
}

const REFRESH_MS = 45_000;
const vars = (v: Record<string, number>) => v as React.CSSProperties;
const hour = (m: number) => {
  const h = (m / 60) % 24;
  return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
};
const everyMinute = (cb: () => void) => {
  const id = setInterval(cb, 20_000);
  return () => clearInterval(id);
};

/** Puts overlapping shows on separate lanes, earliest first. */
export function lanesOf(shows: BoardShow[]) {
  const ends: number[] = [];
  const at = [...shows]
    .sort((a, b) => a.start - b.start)
    .map((s) => {
      const free = ends.findIndex((e) => e <= s.start);
      const lane = free < 0 ? ends.length : free;
      ends[lane] = s.end;
      return { s, lane };
    });
  return { at, lanes: ends.length };
}

/** A day of shows on a real time axis: across on wide screens, down on phones. Refreshes while visible. */
export function ShowBoard({
  days,
  t,
  locale,
  updated,
  title,
}: {
  days: BoardDay[];
  t: SiteMessages;
  locale: Locale;
  updated: string;
  title: React.ReactNode;
}) {
  const [sel, setSel] = useState(() => days.find((d) => d.places.length)?.key ?? days[0]?.key);
  const [col, setCol] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const city = useCity();
  const router = useRouter();
  const copy = hallCopy(locale);
  const now = useSyncExternalStore(
    everyMinute,
    () => Math.floor(Date.now() / 60_000),
    () => 0,
  );
  const day = days.find((d) => d.key === sel) ?? days[0];

  useEffect(() => {
    const id = setInterval(
      () => document.visibilityState === "visible" && router.refresh(),
      REFRESH_MS,
    );
    return () => clearInterval(id);
  }, [router]);

  const places = [...(day?.places ?? [])].sort(
    (a, b) => Number(b.citySlug === city) - Number(a.citySlug === city),
  );
  const shows = places.flatMap((p) => p.shows);
  const from = Math.floor(Math.min(...shows.map((s) => s.start)) / 60) * 60;
  const to = Math.max(from + 360, Math.ceil(Math.max(...shows.map((s) => s.end)) / 60) * 60);
  const at = now - (day?.midnight ?? 0) / 60_000;
  const jump = (i: number) => {
    const el = scroller.current;
    const place = el?.querySelectorAll<HTMLElement>(".board-place")[i];
    if (el && place) el.scrollTo({ left: place.offsetLeft, behavior: "smooth" });
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          {title}
          <p className="text-fg-2 mt-2 text-[15px]">{copy.boardHint}</p>
        </div>
        <div
          role="tablist"
          aria-label={t.film.showtimes}
          className="no-scrollbar -mx-[var(--gutter)] flex max-w-[100vw] gap-1 overflow-x-auto px-[calc(var(--gutter)-12px)] md:mx-0 md:-me-3 md:px-0"
        >
          {days.map((d) => (
            <button
              key={d.key}
              type="button"
              role="tab"
              aria-selected={d.key === sel}
              aria-label={`${d.dow} ${d.day} ${d.month}`}
              onClick={() => {
                setSel(d.key);
                setCol(0);
                scroller.current?.scrollTo({ left: 0 });
              }}
              className={cn(
                "text-fg-3 hover:text-fg aria-selected:text-fg group flex h-[72px] min-w-[58px] shrink-0 flex-col items-center px-3 transition-colors",
                !d.places.length && "opacity-45",
              )}
            >
              <span className="text-[13.5px] font-[580]">{d.dow}</span>
              <span className="text-[25px] leading-[1.15] font-[720] [font-stretch:112%] tabular-nums">
                {d.day}
              </span>
              <i
                aria-hidden
                className="bg-line-2 group-aria-selected:bg-amber mt-auto mb-1.5 h-1 w-4 rounded-full transition-colors group-aria-selected:shadow-[0_5px_12px_-1px_rgb(243_182_91/0.55)]"
              />
            </button>
          ))}
        </div>
      </div>

      <div key={sel} role="tabpanel" className="animate-fade mt-6 md:mt-8">
        {places.length === 0 ? (
          <EmptyState art="seats" title={t.film.noShows} body={t.film.noShowsBody} />
        ) : (
          <>
            {places.length > 1 && (
              <div
                role="group"
                aria-label={copy.jump}
                className="no-scrollbar -mx-[var(--gutter)] mb-3 flex gap-5 overflow-x-auto px-[var(--gutter)] md:hidden"
              >
                {places.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={i === col}
                    onClick={() => jump(i)}
                    className="text-fg-3 aria-pressed:text-fg h-11 shrink-0 text-[15.5px] font-[620] transition-colors"
                  >
                    {p.title}
                  </button>
                ))}
              </div>
            )}
            <div className="board" style={vars({ "--span": to - from })}>
              <div aria-hidden className="board-ticks">
                {Array.from({ length: (to - from) / 60 + 1 }, (_, i) => (
                  <i key={i} style={vars({ "--s": i * 60 })}>
                    <span>{hour(from + i * 60)}</span>
                  </i>
                ))}
              </div>
              <div
                ref={scroller}
                className="board-scroll no-scrollbar"
                onScroll={(e) => {
                  const x = e.currentTarget.scrollLeft + 60;
                  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".board-place")];
                  setCol(
                    Math.max(
                      0,
                      all.findLastIndex((el) => el.offsetLeft <= x),
                    ),
                  );
                }}
              >
                <ul className="board-places">
                  {places.map((p) => {
                    const { at: laid, lanes } = lanesOf(p.shows);
                    return (
                      <li key={p.id} className="board-place" style={vars({ "--lanes": lanes })}>
                        <div className="board-name">
                          {p.href ? (
                            <Link href={p.href} className="hover:text-fg-2 transition-colors">
                              {p.title}
                            </Link>
                          ) : (
                            <h3>{p.title}</h3>
                          )}
                          <p>{p.sub}</p>
                        </div>
                        <ul className="board-lane">
                          {laid.map(({ s, lane }) => (
                            <li
                              key={s.id}
                              className="board-show"
                              style={vars({
                                "--s": s.start - from,
                                "--d": s.end - s.start,
                                "--l": lane,
                              })}
                            >
                              <Show s={s} place={p.title} t={t} locale={locale} />
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {at >= from && at <= to && (
                <div aria-hidden className="board-now" style={vars({ "--s": at - from })}>
                  <span>{copy.now}</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="text-fg-2 mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px]">
        <span className="flex items-center gap-2">
          <i aria-hidden className="seat-key" />
          {copy.taken}
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden className="seat-key opacity-25" />
          {copy.free}
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden className="seat-key text-amber" />
          {t.film.fastFilling}
        </span>
        <span className="ms-auto">{fmt(t.film.updated, { time: updated })}</span>
      </div>
    </div>
  );
}

function Show({
  s,
  place,
  t,
  locale,
}: {
  s: BoardShow;
  place: string;
  t: SiteMessages;
  locale: Locale;
}) {
  const what = [s.format, ...(s.screen === s.format ? [] : [s.screen]), s.language].join(", ");
  const label = `${s.film?.title ?? place}, ${s.time} ${s.meridiem}, ${what}, ${
    s.soldOut ? t.film.housefull : fmt(t.film.seatsLeft, { n: s.seatsLeft })
  }, ${s.price}`;
  const body = (
    <>
      {s.film?.still && (
        <Image src={s.film.still} alt="" fill sizes="400px" className="show-still object-cover" />
      )}
      <span className="show-time">
        <b>{s.time}</b> <small>{s.meridiem}</small>
        <span className="show-price">{s.soldOut ? t.film.housefull : s.price}</span>
      </span>
      {s.film && <span className="show-film">{s.film.title}</span>}
      <span className="show-meta">
        {s.fastFilling && !s.soldOut && <em>{t.film.fastFilling}</em>}
        {s.format} · {s.language}
      </span>
      <i
        aria-hidden
        className="show-seats"
        style={vars({ "--taken": s.soldOut ? 1 : Math.max(0.03, Math.min(1, s.occupancy)) })}
      />
    </>
  );
  const kind = cn("show", s.film && "show-pic", s.fastFilling && "show-fast");
  return s.soldOut ? (
    <span aria-label={label} aria-disabled className={cn(kind, "show-out")}>
      {body}
    </span>
  ) : (
    <Link href={`/${locale}/book/${s.id}`} aria-label={label} className={kind}>
      {body}
    </Link>
  );
}
