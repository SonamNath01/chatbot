"use client";
import Image from "next/image";
import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { audienceIn, Stage, thinned, useWorldStatus, type HallSpec } from "@/components/world";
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
  trailer: string | null;
}
export type NextShows = Record<
  string,
  { at: number; time: string; cinema: string; tomorrow: boolean }
>;

const DUR = 11_000;
const OPENED = "interval:opened";

/**
 * The hall with a film running. The first visit of a session starts at the projector with the house lights
 * up; they fall, the film strikes, and the camera walks down to the seats.
 */
export function Hero({
  reel,
  films,
  next,
  locale,
  t,
  trailerClose,
  hall,
  startsIn,
}: {
  films: HeroFilm[];
  reel: string[];
  next: Promise<NextShows>;
  locale: string;
  t: SiteMessages["home"];
  trailerClose: string;
  hall: HallSpec | null;
  startsIn: string;
}) {
  const [cur, setCur] = useState(0);
  const [paused, setPaused] = useState(false);
  const [phase, setPhase] = useState<"wait" | "opening" | "film">("wait");
  const still = useStillCut();
  const { ready, supported } = useWorldStatus();
  const touchX = useRef(0);
  const go = (i: number) => setCur((i + films.length) % films.length);

  useEffect(() => {
    if (!ready || phase === "film") return;
    const seen = still || sessionStorage.getItem(OPENED);
    sessionStorage.setItem(OPENED, "1");
    const steps = seen
      ? [setTimeout(() => setPhase("film"))]
      : [setTimeout(() => setPhase("opening")), setTimeout(() => setPhase("film"), 1500)];
    return () => steps.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, still]);

  useEffect(() => {
    if (still || paused || films.length < 2 || (supported && phase !== "film")) return;
    const id = setTimeout(() => go(cur + 1), DUR);
    return () => clearTimeout(id);
  });

  const [first, setFirst] = useState<number | null>(null);
  const now = useMinute();
  useEffect(() => {
    let alive = true;
    next.then((all) => {
      const at = Math.min(...Object.values(all).map((s) => s.at));
      if (alive && Number.isFinite(at)) setFirst(at);
    });
    return () => {
      alive = false;
    };
  }, [next]);
  const left = first && now ? (first - now) / 60_000 : null;
  const audience = audienceIn(left) * (phase === "film" ? 1 : 0.4);
  const room = useMemo(() => hall && thinned(hall, audience), [hall, audience]);

  const f = films[cur];
  if (!f) return null;
  const opening = phase === "opening";
  return (
    <Stage
      reel={reel}
      view={opening ? "opening" : "house"}
      film={f.backdrop}
      hall={room}
      house={opening ? 0.95 : left !== null && left > 0 && left < 10 ? 0.32 : 0.1}
      lit={phase === "film"}
      frame={{ y: 0.385, zoom: 0.74 }}
      phone={{ y: 0.31, zoom: 0.96 }}
      aria-roledescription="carousel"
      aria-label={t.featured}
      data-paused={paused || undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1));
      }}
      className="relative isolate h-[max(620px,100svh)] overflow-hidden"
    >
      <div
        aria-hidden
        data-gone={ready || undefined}
        data-now={!supported || undefined}
        className="hero-fallback absolute inset-0 -z-10"
      >
        <Image
          key={f.slug}
          src={f.backdrop}
          alt=""
          fill
          priority={cur === 0}
          sizes="100vw"
          className="animate-fade object-cover object-[62%_30%]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--color-bg)_6%,rgb(10_10_9/0.72)_36%,rgb(10_10_9/0.05)_72%,rgb(10_10_9/0.4))]" />
      </div>
      {ready && (
        <div
          aria-hidden
          className="hero-away absolute inset-x-0 bottom-0 -z-10 h-[42%] bg-[linear-gradient(0deg,rgb(10_10_9/0.86)_0%,rgb(10_10_9/0.4)_50%,rgb(10_10_9/0)_100%)]"
        />
      )}

      <div
        data-hold={opening || undefined}
        className="hero-ui hero-away gutter absolute inset-x-0 bottom-[max(112px,calc(env(safe-area-inset-bottom)+104px))] grid items-end gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto]"
      >
        <div key={f.slug} aria-live="polite" className="min-w-0">
          <h2
            className={cn(
              "unsqueeze font-[820] text-balance [overflow-wrap:anywhere] [font-stretch:125%]",
              f.title.length > 26
                ? "text-[clamp(30px,4.3vw,84px)] leading-[0.96] tracking-[-0.035em]"
                : "text-[clamp(42px,7.4vw,148px)] leading-[0.88] tracking-[-0.045em]",
            )}
          >
            {f.title}
          </h2>
          <p className="text-fg-2 animate-rise mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-[540] [animation-delay:160ms] md:text-[16px]">
            {f.local && <span className="text-fg">{f.local}</span>}
            {f.rating && (
              <span className="text-fg inline-flex items-center gap-1.5 tabular-nums">
                <Icon name="star" className="text-amber size-[15px]" />
                {f.rating}
              </span>
            )}
            <span>{f.meta}</span>
          </p>
          <div className="animate-rise mt-6 flex flex-wrap items-center gap-3 [animation-delay:240ms]">
            <Link
              href={`/${locale}/movies/${f.slug}#showtimes`}
              className="bg-fg flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full px-[26px] text-[16px] font-[640] whitespace-nowrap text-[#0d0c0b] transition-[background-color,transform] duration-300 hover:bg-white active:scale-[0.96] sm:flex-none"
            >
              <Icon name="ticket" />
              {t.book}
            </Link>
            {f.trailer && (
              <TrailerButton
                embed={f.trailer}
                label={`${f.title} · ${t.trailer}`}
                close={trailerClose}
                className="glass hover:bg-fg/22 flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full px-[26px] text-[16px] font-[640] whitespace-nowrap transition-[background-color,transform] duration-300 active:scale-[0.96] sm:flex-none"
              >
                <Icon name="play" />
                {t.trailer}
              </TrailerButton>
            )}
            <Suspense fallback={<span className="h-[38px] basis-full sm:basis-auto" />}>
              <NextShow next={next} slug={f.slug} t={t} now={now} startsIn={startsIn} />
            </Suspense>
          </div>
        </div>

        <div role="tablist" aria-label={t.featured} className="flex gap-2 lg:gap-2.5">
          {films.map((x, i) => (
            <button
              key={x.slug}
              type="button"
              role="tab"
              aria-selected={i === cur}
              aria-current={i === cur || undefined}
              aria-label={x.title}
              onClick={() => go(i)}
              className="screen-edge group/tab relative h-11 flex-1 opacity-60 transition-[opacity,flex-grow] duration-600 ease-[var(--ease-out)] hover:opacity-100 aria-selected:flex-[1.9] aria-selected:opacity-100 lg:h-[74px] lg:w-[76px] lg:flex-none lg:transition-[opacity,width] lg:aria-selected:w-[164px]"
            >
              <Image src={x.thumb} alt="" fill sizes="164px" className="object-cover" />
              <span className="pager-fill bg-fg absolute inset-x-0 bottom-0 h-[3px]" />
            </button>
          ))}
        </div>
      </div>
    </Stage>
  );
}

const everyMinute = (tick: () => void) => {
  const id = setInterval(tick, 20_000);
  return () => clearInterval(id);
};
export const useMinute = () =>
  useSyncExternalStore(
    everyMinute,
    () => Math.floor(Date.now() / 20_000) * 20_000,
    () => null,
  );

export function NextShow({
  next,
  slug,
  t,
  now,
  startsIn,
}: {
  next: Promise<NextShows>;
  slug: string;
  t: SiteMessages["home"];
  now: number | null;
  startsIn: string;
}) {
  const s = use(next)[slug];
  if (!s) return null;
  const left = now ? Math.ceil((s.at - now) / 60_000) : 0;
  return (
    <span className="text-fg-2 basis-full text-[14px] leading-[1.35] sm:ml-2.5 sm:basis-auto">
      <b className="text-fg block font-[600] tabular-nums">
        {s.tomorrow && `${t.tomorrow} `}
        {s.time}
        {left > 0 && left <= 60 && (
          <span className="text-amber ml-2">{fmt(startsIn, { n: left })}</span>
        )}
      </b>
      {fmt(t.nextShow, { cinema: s.cinema })}
    </span>
  );
}
