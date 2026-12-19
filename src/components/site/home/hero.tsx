"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Projector } from "@/components/motion/projector";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { fmt } from "@/lib/i18n";
import { ease } from "@/lib/motion";
import type { FilmPalette } from "@/lib/types";
import type { SiteMessages } from "@/messages/site";

export interface HeroFilm {
  slug: string;
  title: string;
  local?: string;
  tagline: string;
  palette: FilmPalette;
  meta: string[];
}

const ROTATE_MS = 9000;
const noop = () => () => {};

export function Hero({
  films,
  t,
  locale,
}: {
  films: HeroFilm[];
  t: SiteMessages["home"];
  locale: string;
}) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const hydrating = useSyncExternalStore(
    noop,
    () => false,
    () => true,
  );
  const [cut, setCut] = useState(0);
  const still = useStillCut();
  const film = films[i];
  const go = (n: number) => {
    setI((n + films.length) % films.length);
    setCut((c) => c + 1);
  };

  useEffect(() => {
    if (paused || still || films.length < 2) return;
    const id = setTimeout(() => {
      setI((x) => (x + 1) % films.length);
      setCut((c) => c + 1);
    }, ROTATE_MS);
    return () => clearTimeout(id);
  }, [i, paused, still, films.length]);

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <section
      aria-roledescription="carousel"
      aria-label={t.eyebrow}
      className="mx-auto w-full max-w-[1440px] px-5 pt-6 md:px-10 md:pt-10 xl:px-16"
    >
      <div className="micro text-ink-3 flex items-center justify-between gap-4">
        <span className="text-exit flex items-center gap-2">
          <span aria-hidden className="bg-exit size-1.5" />
          {t.eyebrow}
        </span>
        <span className="tabular">{fmt(t.reel, { n: pad(i + 1), total: pad(films.length) })}</span>
        <span className="tabular hidden md:inline">{t.aspect}</span>
      </div>

      <div
        className={cn(
          "bg-house relative mt-4 aspect-[16/11] overflow-hidden sm:aspect-[16/9] lg:aspect-[2.39/1]",
          !still && "hero-beam",
        )}
      >
        <Projector palette={film.palette} label={`${film.title}: ${film.tagline}`} />
        {!still && cut > 0 && (
          <span
            key={cut}
            aria-hidden
            className="hero-splice bg-house pointer-events-none absolute inset-0"
          />
        )}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-3 md:p-5">
          <span className="micro text-house-ink-3 tabular hidden sm:inline">
            24 FPS · FR {pad(i + 1)}
          </span>
          {films.length > 1 && (
            <span className="ml-auto flex gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? t.play : t.pause}
                className="text-house-ink hover:bg-house-2 grid size-10 place-items-center rounded-xs transition-colors"
              >
                <svg aria-hidden viewBox="0 0 12 12" className="size-3">
                  {paused ? (
                    <path d="M3 1.5l7 4.5-7 4.5z" fill="currentColor" />
                  ) : (
                    <path d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor" />
                  )}
                </svg>
              </button>
              <button
                type="button"
                onClick={() => go(i + 1)}
                aria-label={t.nextFilm}
                className="text-house-ink hover:bg-house-2 grid size-10 place-items-center rounded-xs transition-colors"
              >
                <svg aria-hidden viewBox="0 0 12 12" className="size-3">
                  <path d="M2 1.5l6 4.5-6 4.5zM9 2h1.5v8H9z" fill="currentColor" />
                </svg>
              </button>
            </span>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:mt-10 lg:grid-cols-12 lg:gap-10">
        <h1 className="font-display text-display-xl lg:col-span-8">
          <AnimatePresence mode="wait" initial={!hydrating}>
            <motion.span
              key={film.slug}
              className="block"
              exit={still ? { opacity: 0 } : undefined}
              transition={{ duration: 0.12 }}
            >
              {film.title.split(" ").map((w, k) => (
                <span
                  key={k}
                  className="mr-[0.22em] inline-block overflow-hidden pb-[0.08em] align-top last:mr-0"
                >
                  <motion.span
                    className={cn(
                      "inline-block",
                      k === film.title.split(" ").length - 1 && "italic",
                    )}
                    initial={still ? { opacity: 0 } : { y: "108%" }}
                    animate={still ? { opacity: 1 } : { y: "0%" }}
                    exit={still ? { opacity: 0 } : { y: "-108%" }}
                    transition={
                      still
                        ? { duration: 0.12 }
                        : { duration: 0.7, ease: ease.out, delay: k * 0.07 }
                    }
                  >
                    {w}
                  </motion.span>
                </span>
              ))}
            </motion.span>
          </AnimatePresence>
          {film.local && (
            <span className="text-title text-ink-3 mt-3 block font-sans">{film.local}</span>
          )}
        </h1>
        <div className="flex flex-col justify-end gap-5 lg:col-span-4 lg:pb-3">
          <p className="micro text-ink-2 flex flex-wrap gap-x-2 gap-y-1">
            {film.meta.map((m, k) => (
              <span key={k} className="flex gap-2">
                {k > 0 && (
                  <span aria-hidden className="text-ink-3">
                    ·
                  </span>
                )}
                {m}
              </span>
            ))}
          </p>
          <p className="font-display max-w-md text-[24px] leading-snug italic">{film.tagline}</p>
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink
              href={`/${locale}/movies/${film.slug}#showtimes`}
              variant="accent"
              size="lg"
              magnetic
            >
              {t.book}
              <svg aria-hidden viewBox="0 0 16 16" className="size-4">
                <path
                  d="M3 8h9M8.5 4l4 4-4 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </ButtonLink>
            <div className="ml-1 flex gap-1.5" role="tablist" aria-label={t.eyebrow}>
              {films.map((f, k) => (
                <button
                  key={f.slug}
                  type="button"
                  role="tab"
                  aria-selected={k === i}
                  aria-label={f.title}
                  onClick={() => go(k)}
                  className="group grid h-11 w-7 place-items-center"
                >
                  <span
                    className={cn(
                      "block h-4 w-5 border transition-colors",
                      k === i ? "border-ink bg-ink" : "border-rule-strong group-hover:border-ink",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
