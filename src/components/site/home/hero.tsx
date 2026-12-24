"use client";
import Image from "next/image";
import Link from "next/link";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { Stage, useWorldStatus, type HallSpec } from "@/components/world";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { fmt } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "../icons";
import { TrailerButton } from "../trailer";

export interface HeroFilm {
  slug: string;
  title: string;
  local?: string;
  backdrop: string;
  thumb: string;
  rating: string | null;
  meta: string;
  synopsis: string;
  trailer: string | null;
}
export type NextShows = Record<string, { time: string; cinema: string; tomorrow: boolean }>;

const DUR = 8000;

/** Full-bleed stills of the featured films: slow push-in, crossfade, pager with progress, swipe on touch. */
export function Hero({
  films,
  next,
  locale,
  t,
  trailerClose,
  hall,
}: {
  films: HeroFilm[];
  next: Promise<NextShows>;
  locale: string;
  t: SiteMessages["home"];
  trailerClose: string;
  hall: HallSpec | null;
}) {
  const [cur, setCur] = useState(0);
  const [shown, setShown] = useState(0);
  const [out, setOut] = useState(false);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(() => new Set([0, 1]));
  const still = useStillCut();
  const { ready } = useWorldStatus();
  const touchX = useRef(0);

  const go = (i: number) => {
    if (i === cur) return;
    setCur(i);
    setSeen((s) => new Set(s).add(i).add((i + 1) % films.length));
    setOut(true);
  };

  useEffect(() => {
    if (!out) return;
    const id = setTimeout(
      () => {
        setShown(cur);
        setOut(false);
      },
      still ? 0 : 260,
    );
    return () => clearTimeout(id);
  }, [out, cur, still]);

  useEffect(() => {
    if (still || paused || films.length < 2) return;
    const id = setTimeout(() => go((cur + 1) % films.length), DUR);
    return () => clearTimeout(id);
  });

  const f = films[shown];
  if (!f) return null;
  return (
    <Stage
      view="house"
      film={films[cur].backdrop}
      hall={hall}
      house={0.12}
      frame={{ y: 0.4 }}
      aria-roledescription="carousel"
      aria-label={t.featured}
      data-paused={paused || undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go((cur + (dx < 0 ? 1 : films.length - 1)) % films.length);
      }}
      className="relative isolate h-[max(600px,100svh)] overflow-hidden"
    >
      <div
        aria-hidden
        data-gone={ready || undefined}
        className="absolute inset-0 -z-10 transition-opacity duration-1000 data-gone:opacity-0"
      >
        {films.map(
          (x, i) =>
            seen.has(i) && (
              <Image
                key={x.slug}
                src={x.backdrop}
                alt=""
                fill
                priority={i === 0}
                sizes="100vw"
                data-on={i === cur || undefined}
                className="hero-still object-cover object-[62%_50%] md:object-[50%_30%]"
              />
            ),
        )}
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,var(--color-bg)_0%,rgb(10_10_9/0.78)_34%,rgb(10_10_9/0.1)_66%,rgb(10_10_9/0.35)_100%)] md:bg-[linear-gradient(90deg,rgb(10_10_9/0.82)_0%,rgb(10_10_9/0.42)_34%,rgb(10_10_9/0)_62%),linear-gradient(0deg,var(--color-bg)_0%,rgb(10_10_9/0.6)_22%,rgb(10_10_9/0)_52%)]"
      />

      <div
        data-out={out || undefined}
        aria-live="polite"
        className="hero-body absolute bottom-[66px] left-[var(--gutter)] w-[min(620px,calc(100%-2*var(--gutter)))] xl:bottom-[clamp(72px,9vh,120px)]"
      >
        <p className="text-fg-2 mb-4 text-[15px] font-[600]">{t.kicker}</p>
        <h2 className="mb-4 text-[clamp(40px,5.6vw,104px)] leading-[0.92] font-[800] tracking-[-0.04em] text-balance [overflow-wrap:anywhere] [font-stretch:125%]">
          {f.title}
        </h2>
        <p className="text-fg-2 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] font-[540]">
          {f.local && <span className="text-fg">{f.local}</span>}
          {f.rating && (
            <span className="text-fg inline-flex items-center gap-1.5 tabular-nums">
              <Icon name="star" className="text-amber size-[15px]" />
              {f.rating}
            </span>
          )}
          <span>{f.meta}</span>
        </p>
        <p className="mb-6 line-clamp-2 max-w-[50ch] text-[clamp(15.5px,1.1vw,18px)] leading-normal text-[rgb(244_241_234/0.84)] md:mb-7 md:line-clamp-3">
          {f.synopsis}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/${locale}/movies/${f.slug}#showtimes`}
            className="bg-fg flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full px-[26px] text-[16px] font-[620] whitespace-nowrap text-[#0d0c0b] transition-[background-color,transform] duration-300 hover:bg-white active:scale-[0.96] sm:flex-none"
          >
            <Icon name="ticket" />
            {t.book}
          </Link>
          {f.trailer && (
            <TrailerButton
              embed={f.trailer}
              label={`${f.title} · ${t.trailer}`}
              close={trailerClose}
              className="glass hover:bg-fg/22 flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full px-[26px] text-[16px] font-[620] whitespace-nowrap transition-[background-color,transform] duration-300 active:scale-[0.96] sm:flex-none"
            >
              <Icon name="play" />
              {t.trailer}
            </TrailerButton>
          )}
          <Suspense fallback={<span className="h-[38px] basis-full sm:basis-auto" />}>
            <NextShow next={next} slug={f.slug} t={t} />
          </Suspense>
        </div>
      </div>

      <div
        role="tablist"
        aria-label={t.featured}
        className="absolute bottom-[30px] left-[var(--gutter)] flex gap-1.5 xl:right-[var(--gutter)] xl:bottom-[clamp(72px,9vh,120px)] xl:left-auto xl:gap-3"
      >
        {films.map((x, i) => (
          <button
            key={x.slug}
            type="button"
            role="tab"
            aria-selected={i === cur}
            aria-current={i === cur || undefined}
            aria-label={x.title}
            onClick={() => go(i)}
            className="bg-fg/30 relative h-1 w-[26px] overflow-hidden rounded-full transition-[width,opacity,transform] duration-500 aria-selected:w-11 xl:aspect-video xl:h-auto xl:w-[clamp(96px,8.4vw,150px)] xl:rounded-[10px] xl:bg-transparent xl:opacity-50 xl:hover:opacity-85 xl:aria-selected:w-[clamp(96px,8.4vw,150px)] xl:aria-selected:-translate-y-1 xl:aria-selected:opacity-100"
          >
            <Image
              src={x.thumb}
              alt=""
              fill
              sizes="150px"
              className="hidden object-cover xl:block"
            />
            <span className="pager-fill bg-fg absolute inset-0 xl:top-auto xl:h-[3px]" />
          </button>
        ))}
      </div>
    </Stage>
  );
}

function NextShow({
  next,
  slug,
  t,
}: {
  next: Promise<NextShows>;
  slug: string;
  t: SiteMessages["home"];
}) {
  const s = use(next)[slug];
  if (!s) return null;
  return (
    <span className="text-fg-2 basis-full text-[14px] leading-[1.35] sm:ml-2.5 sm:basis-auto">
      <b className="text-fg block font-[600] tabular-nums">
        {s.tomorrow && `${t.tomorrow} `}
        {s.time}
      </b>
      {fmt(t.nextShow, { cinema: s.cinema })}
    </span>
  );
}
