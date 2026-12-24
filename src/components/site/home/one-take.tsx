"use client";
import Image from "next/image";
import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { beats, filmOn, FIRST, Stage, useWorldStatus, world } from "@/components/world";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "../icons";
import { NextShow, useMinute, type HeroFilm, type NextShows } from "./hero";

/**
 * One take, driven by the scroll: out of the seat, through the burning screen, and past every film playing
 * tonight. `children` is the plain poster wall for guests without 3D or with motion turned down.
 */
export function OneTake({
  films,
  reel,
  next,
  title,
  all,
  locale,
  startsIn,
  t,
  children,
}: {
  films: HeroFilm[];
  reel: string[];
  next: Promise<NextShows>;
  title: string;
  all: { href: string; label: string };
  locale: string;
  startsIn: string;
  t: SiteMessages["home"];
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStillCut();
  const { supported, ready } = useWorldStatus();
  const [on, setOn] = useState(-1);
  const now = useMinute();
  const n = films.length;
  const plain = !supported || still || n < 3;

  useEffect(() => {
    if (plain) return;
    const read = () => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const lead = innerHeight * 0.6;
      const p = (lead - box.top) / (box.height - innerHeight + lead);
      world.progress = Math.min(1, Math.max(0, p));
      setOn(filmOn(world.progress, n));
    };
    read();
    addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => {
      removeEventListener("scroll", read);
      removeEventListener("resize", read);
    };
  }, [plain, n]);

  if (plain) return children;

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const lead = innerHeight * 0.6;
    const p = (FIRST + i) / beats(n);
    const top = el.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top - lead + p * (el.offsetHeight - innerHeight + lead), behavior: "smooth" });
  };

  return (
    <div ref={ref} style={{ height: `${Math.round(beats(n) * 64 + 100)}svh` }}>
      <Stage
        view="passage"
        reel={reel}
        house={0}
        frame={{ y: 0.385, zoom: 0.74 }}
        phone={{ y: 0.31, zoom: 0.96 }}
        aria-labelledby="now-title"
        id="now"
        className="sticky top-0 h-svh overflow-hidden"
      >
        {!ready && on >= 0 && (
          <Image
            src={films[on].backdrop}
            alt=""
            fill
            sizes="100vw"
            className="-z-10 object-cover"
          />
        )}
        <div
          data-on={on >= 0 || undefined}
          className="gutter absolute inset-x-0 top-[84px] flex items-baseline justify-between gap-6 opacity-0 transition-opacity duration-500 data-on:opacity-100 md:top-[104px]"
        >
          <h2 id="now-title" className="text-[17px] font-[640]">
            {title}
          </h2>
          <Link
            href={all.href}
            className="text-fg-2 hover:text-fg text-[15px] font-[560] transition-colors"
          >
            {all.label}
          </Link>
        </div>
        <ol>
          {films.map((f, i) => (
            <li
              key={f.slug}
              inert={i !== on}
              data-on={i === on || undefined}
              className={cn(
                "take gutter absolute bottom-[max(140px,calc(env(safe-area-inset-bottom)+132px))] md:bottom-[13vh] md:max-w-[min(56vw,900px)]",
                i % 2 ? "md:right-0 md:text-right" : "left-0",
              )}
            >
              <h3
                className={cn(
                  "take-title font-[820] text-balance [font-stretch:125%]",
                  f.title.length > 18
                    ? "text-[clamp(32px,4.4vw,88px)] leading-[0.96] tracking-[-0.035em]"
                    : "text-[clamp(44px,6.6vw,132px)] leading-[0.88] tracking-[-0.045em]",
                )}
              >
                <span>{f.title}</span>
              </h3>
              <p className="take-more text-fg-2 mt-4 text-[15px] font-[540] md:text-[16px]">
                {f.local && <span className="text-fg mr-3">{f.local}</span>}
                {f.meta}
              </p>
              <div
                className={cn(
                  "take-more mt-6 flex flex-wrap items-center gap-3",
                  i % 2 && "md:justify-end",
                )}
              >
                <Link
                  href={`/${locale}/movies/${f.slug}#showtimes`}
                  className="bg-fg text-bg flex h-[52px] items-center gap-2.5 rounded-full px-[26px] text-[16px] font-[640] whitespace-nowrap transition-[background-color,transform] duration-300 hover:bg-white active:scale-[0.96]"
                >
                  <Icon name="ticket" />
                  {t.book}
                </Link>
                <Suspense fallback={null}>
                  <NextShow next={next} slug={f.slug} t={t} now={now} startsIn={startsIn} />
                </Suspense>
              </div>
            </li>
          ))}
        </ol>
        <nav
          aria-label={title}
          data-on={on >= 0 || undefined}
          className="gutter absolute inset-x-0 bottom-[max(96px,calc(env(safe-area-inset-bottom)+88px))] flex gap-1.5 opacity-0 transition-opacity duration-500 data-on:opacity-100 md:inset-x-auto md:bottom-10 md:left-1/2 md:-translate-x-1/2 md:px-0"
        >
          {films.map((f, i) => (
            <button
              key={f.slug}
              type="button"
              aria-label={f.title}
              aria-current={i === on || undefined}
              onClick={() => goTo(i)}
              className="group grid h-8 flex-1 place-items-center md:w-10 md:flex-none"
            >
              <span className="bg-fg/25 group-hover:bg-fg/60 group-aria-current:bg-amber h-1 w-full rounded-full transition-colors duration-300 group-aria-current:shadow-[0_4px_14px_rgb(243_182_91/0.7)]" />
            </button>
          ))}
        </nav>
      </Stage>
    </div>
  );
}
