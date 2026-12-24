"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import { fmt } from "@/lib/i18n";
import { useCity } from "../city";
import { Icon } from "../icons";
import type { HomeCopy } from "./copy";

export interface ProgrammeShow {
  id: string;
  title: string;
  still: string | null;
  start: number;
  end: number;
  time: string;
  meta: string;
  price: string;
  taken: number;
  soldOut: boolean;
}
export interface ProgrammeCinema {
  slug: string;
  citySlug: string;
  name: string;
  screens: { id: string; name: string; shows: ProgrammeShow[] }[];
}

const HALF = 1_800_000;
const HOUR = 3_600_000;
const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
});
const tick = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};

/** The evening as it will really run: one line per hall, each show as long as its film, and the time now. */
export function Programme({
  cinemas,
  locale,
  today,
  copy,
}: {
  cinemas: ProgrammeCinema[];
  locale: string;
  today: boolean;
  copy: HomeCopy;
}) {
  const city = useCity();
  const [picked, setPicked] = useState<string | null>(null);
  const now = useSyncExternalStore(
    tick,
    () => Math.floor(Date.now() / 30_000) * 30_000,
    () => 0,
  );
  const scroller = useRef<HTMLDivElement>(null);
  const cinema =
    cinemas.find((c) => c.slug === picked) ??
    cinemas.find((c) => c.citySlug === city) ??
    cinemas[0];
  const screens = [...(cinema?.screens ?? [])].sort((a, b) => a.shows[0].start - b.shows[0].start);
  const shows = screens.flatMap((s) => s.shows);
  const t0 = Math.floor(Math.min(...shows.map((s) => s.start)) / HALF) * HALF;
  const t1 = Math.max(...shows.map((s) => s.end));
  const first = Math.ceil(t0 / HOUR) * HOUR - (t0 % HOUR ? HALF : 0);
  const at = (t: number) => `calc(var(--min) * ${((t - t0) / 60_000).toFixed(1)})`;

  useEffect(() => {
    scroller.current?.scrollTo({ left: 0 });
  }, [cinema?.slug]);
  if (!cinema || !shows.length) return null;
  const jump = (dir: number) =>
    scroller.current?.scrollBy({
      left: dir * scroller.current.clientWidth * 0.7,
      behavior: "smooth",
    });

  return (
    <section aria-labelledby="programme-title" className="pt-[clamp(72px,9vw,140px)]">
      <div className="gutter flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <h2 id="programme-title" className="font-display text-display-m">
            {today ? copy.tonight : copy.tomorrow}
          </h2>
          <p className="text-fg-2 mt-2.5 max-w-[52ch] text-[15.5px]">{copy.tonightLead}</p>
        </div>
        <div
          role="group"
          aria-label={copy.pickCinema}
          className="no-scrollbar -mx-[var(--gutter)] flex gap-6 overflow-x-auto px-[var(--gutter)] md:mx-0 md:px-0"
        >
          {cinemas.map((c) => (
            <button
              key={c.slug}
              type="button"
              aria-pressed={c === cinema}
              onClick={() => setPicked(c.slug)}
              className="text-fg-3 hover:text-fg aria-pressed:text-fg group flex h-11 shrink-0 items-center gap-2.5 text-[16px] font-[600] transition-colors"
            >
              <i
                aria-hidden
                className="bg-line-2 group-aria-pressed:bg-amber h-1 w-4 rounded-full transition-colors group-aria-pressed:shadow-[0_5px_12px_-1px_rgb(243_182_91/0.55)]"
              />
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-labelledby="programme-title"
        className="no-scrollbar relative mt-8 overflow-x-auto overscroll-x-contain [--min:2.7px] md:[--min:4.4px]"
      >
        <div
          className="relative pl-[var(--gutter)]"
          style={{ width: `calc(${at(t1)} + var(--gutter) * 2)` }}
        >
          <div aria-hidden className="relative h-9">
            {Array.from({ length: Math.ceil((t1 - first) / HALF) }, (_, i) => first + i * HALF)
              .filter((t) => t >= t0 && t % HOUR === HALF)
              .map((t) => (
                <span
                  key={t}
                  style={{ left: at(t) }}
                  className="text-fg-3 absolute top-0 text-[13.5px] font-[560] whitespace-nowrap tabular-nums"
                >
                  {clock.format(t)}
                </span>
              ))}
          </div>
          <ul key={cinema.slug} className="grid gap-5">
            {screens.map((s, row) => (
              <li key={s.id}>
                <h3 className="text-fg-2 sticky left-[var(--gutter)] mb-2 inline-block text-[14px] font-[600]">
                  {s.name}
                </h3>
                <div className="relative h-[92px] md:h-[104px]">
                  {s.shows.map((x) => (
                    <Link
                      key={x.id}
                      href={`/${locale}/book/${x.id}`}
                      aria-disabled={x.soldOut || undefined}
                      style={{
                        left: at(x.start),
                        width: `calc(var(--min) * ${(x.end - x.start) / 60_000} - 6px)`,
                        animationDelay: `${row * 60}ms`,
                      }}
                      className={cn(
                        "screen-edge bg-bg-2 animate-rise group absolute inset-y-0 block",
                        x.soldOut && "opacity-45",
                      )}
                    >
                      {x.still && (
                        <Image
                          src={x.still}
                          alt=""
                          fill
                          sizes="640px"
                          className="object-cover object-[50%_28%] opacity-60 transition-[opacity,transform] duration-700 ease-[var(--ease-out)] group-hover:scale-[1.04] group-hover:opacity-100 group-focus-visible:opacity-100"
                        />
                      )}
                      <span className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_8_7/0.88),rgb(8_8_7/0.62)_45%,rgb(8_8_7/0.12)_85%)]" />
                      <span className="sticky left-0 flex h-full w-fit max-w-full flex-col justify-center px-4">
                        <span className="text-[20px] leading-none font-[720] [font-stretch:112%] tabular-nums md:text-[23px]">
                          {x.time}
                        </span>
                        <span className="mt-1.5 truncate text-[14.5px] font-[600]">{x.title}</span>
                        <span className="text-fg-2 truncate text-[13px]">
                          {x.meta} · {x.soldOut ? copy.sold : fmt(copy.from, { price: x.price })}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        style={{ width: `${Math.round(x.taken * 100)}%` }}
                        className={cn(
                          "absolute bottom-0 left-0 h-[3px]",
                          x.taken > 0.8 ? "bg-coral" : x.taken > 0.55 ? "bg-amber" : "bg-fg/60",
                        )}
                      />
                    </Link>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {today && now > t0 && now < t1 && (
            <div
              aria-hidden
              style={{ left: `calc(var(--gutter) + ${at(now)})` }}
              className="bg-amber pointer-events-none absolute top-6 bottom-0 z-10 w-[2px]"
            >
              <span className="bg-amber text-amber-ink absolute -top-6 left-1/2 -translate-x-1/2 rounded-full px-2.5 py-0.5 text-[13px] font-[680] whitespace-nowrap">
                {copy.now}
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="gutter mt-5 hidden justify-end gap-2 md:flex">
        {([-1, 1] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => jump(d)}
            className="bg-fg/8 hover:bg-fg/14 flex h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-[600] transition-[background-color,transform] active:scale-95"
          >
            {d < 0 && <Icon name="arrow" className="size-[18px] rotate-180" />}
            {d < 0 ? copy.earlier : copy.later}
            {d > 0 && <Icon name="arrow" className="size-[18px]" />}
          </button>
        ))}
      </div>
    </section>
  );
}
