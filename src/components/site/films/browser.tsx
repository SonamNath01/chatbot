"use client";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useId, useState } from "react";
import { FilmCard } from "@/components/poster/film-card";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Sheet } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Odometer } from "@/components/ui/odometer";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import type { Film } from "@/lib/catalog";
import { filmScore, SEARCH_THRESHOLD } from "@/lib/catalog/search";
import { fmt, type Locale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import { ease, spring } from "@/lib/motion";
import { tr, type SiteMessages } from "@/messages/site";
import type { FilmIndex } from "../data";

type Band = "low" | "mid" | "high";
type Access = "subtitles" | "wheelchair" | "loop";
interface Filters {
  lang: string[];
  genre: string[];
  format: string[];
  date: string | null;
  cinema: string | null;
  price: Band | null;
  access: Access[];
}
const EMPTY: Filters = {
  lang: [],
  genre: [],
  format: [],
  date: null,
  cinema: null,
  price: null,
  access: [],
};
const inBand = (p: number, b: Band) =>
  b === "low" ? p < 20000 : b === "mid" ? p >= 20000 && p < 35000 : p >= 35000;
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export function FilmBrowser({
  films,
  index,
  cinemas,
  dates,
  t,
  locale,
}: {
  films: Film[];
  index: Record<string, FilmIndex>;
  cinemas: { id: string; label: string }[];
  dates: { key: string; label: string }[];
  t: SiteMessages;
  locale: Locale;
}) {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim());
  const [f, setF] = useState<Filters>(EMPTY);
  const [sheet, setSheet] = useState(false);
  const still = useStillCut();
  const searchId = useId();
  const tf = t.films;

  const languages = [...new Set(films.flatMap((x) => x.languages))].sort();
  const genres = [...new Set(films.flatMap((x) => x.genres))].sort();
  const formats = ["2d", "3d", "vistara", "rumble", "laser"].filter((x) =>
    films.some((y) => y.formats.includes(x as never)),
  );

  const minPrice = (film: Film) => {
    const m = index[film.id]?.minPrice ?? {};
    const vals = f.date ? [m[f.date]] : Object.values(m);
    const ok = vals.filter((v): v is number => Number.isFinite(v));
    return ok.length ? Math.min(...ok) : null;
  };

  const scored = films
    .map((film) => ({ film, score: query ? filmScore(query, film) : 1 }))
    .filter(({ film, score }) => {
      if (score < SEARCH_THRESHOLD) return false;
      const idx = index[film.id];
      const showing = !!idx?.dates.length;
      if (f.lang.length && !film.languages.some((l) => f.lang.includes(l))) return false;
      if (f.genre.length && !film.genres.some((g) => f.genre.includes(g))) return false;
      if (
        f.format.length &&
        !(idx?.formats.length ? idx.formats : film.formats).some((x) => f.format.includes(x))
      )
        return false;
      if (f.date && !idx?.dates.includes(f.date)) return false;
      if (f.cinema && !idx?.cinemas.includes(f.cinema)) return false;
      if (f.price) {
        const p = minPrice(film);
        if (p == null || !inBand(p, f.price)) return false;
      }
      if (f.access.includes("subtitles") && !idx?.subtitled) return false;
      if (f.access.includes("wheelchair") && !showing) return false;
      if (f.access.includes("loop") && !idx?.loop) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score);
  const now = scored.filter((r) => r.film.status === "now_showing").map((r) => r.film);
  const soon = scored.filter((r) => r.film.status === "coming_soon").map((r) => r.film);
  const total = now.length + soon.length;
  const active =
    f.lang.length +
    f.genre.length +
    f.format.length +
    f.access.length +
    Number(!!f.date) +
    Number(!!f.cinema) +
    Number(!!f.price);

  const groups = (
    <div className="divide-rule flex flex-col divide-y">
      <Group label={tf.date}>
        {dates.map((d) => (
          <Chip
            key={d.key}
            selected={f.date === d.key}
            onClick={() => setF({ ...f, date: f.date === d.key ? null : d.key })}
            className="font-mono text-[13px] uppercase"
          >
            {d.label}
          </Chip>
        ))}
      </Group>
      <Group label={tf.language}>
        {languages.map((l) => (
          <Chip
            key={l}
            selected={f.lang.includes(l)}
            onClick={() => setF({ ...f, lang: toggle(f.lang, l) })}
          >
            {tr(t.langs, l)}
          </Chip>
        ))}
      </Group>
      <Group label={tf.genre}>
        {genres.map((g) => (
          <Chip
            key={g}
            selected={f.genre.includes(g)}
            onClick={() => setF({ ...f, genre: toggle(f.genre, g) })}
          >
            {tr(t.genres, g)}
          </Chip>
        ))}
      </Group>
      <Group label={tf.format}>
        {formats.map((x) => (
          <Chip
            key={x}
            selected={f.format.includes(x)}
            onClick={() => setF({ ...f, format: toggle(f.format, x) })}
          >
            {t.formatNames[x as keyof typeof t.formatNames]}
          </Chip>
        ))}
      </Group>
      <Group label={tf.cinema}>
        {cinemas.map((c) => (
          <Chip
            key={c.id}
            selected={f.cinema === c.id}
            onClick={() => setF({ ...f, cinema: f.cinema === c.id ? null : c.id })}
          >
            {c.label}
          </Chip>
        ))}
      </Group>
      <Group label={tf.price}>
        {(["low", "mid", "high"] as const).map((b) => (
          <Chip
            key={b}
            selected={f.price === b}
            onClick={() => setF({ ...f, price: f.price === b ? null : b })}
          >
            {tf.priceBands[b]}
          </Chip>
        ))}
      </Group>
      <Group label={tf.access}>
        {(["subtitles", "wheelchair", "loop"] as const).map((a) => (
          <Chip
            key={a}
            selected={f.access.includes(a)}
            onClick={() => setF({ ...f, access: toggle(f.access, a) })}
          >
            {tf.accessOptions[a]}
          </Chip>
        ))}
      </Group>
    </div>
  );

  const grid = (list: Film[], label: string) =>
    list.length > 0 && (
      <section aria-label={label} className="mt-10 first:mt-0">
        <h2 className="micro text-ink-3 flex items-center gap-3">
          <span
            aria-hidden
            className={cn("size-1.5", label === tf.nowShowing ? "bg-exit" : "border-ink-3 border")}
          />
          {label}
          <span className="tabular">({list.length})</span>
        </h2>
        <motion.ul
          layout={!still}
          className="mt-5 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:gap-x-6 xl:grid-cols-4"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((film) => {
              const p = minPrice(film);
              return (
                <motion.li
                  key={film.id}
                  layout={!still}
                  initial={{ opacity: 0, scale: still ? 1 : 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: still ? 1 : 0.94 }}
                  transition={
                    still
                      ? { duration: 0.12 }
                      : { ...spring.panel, opacity: { duration: 0.2, ease: ease.out } }
                  }
                >
                  <FilmCard
                    film={film}
                    locale={locale}
                    t={t}
                    morph
                    size="sm"
                    extra={
                      p != null && (
                        <span className="text-ink-2 tabular mt-2 block font-mono text-[13px]">
                          {fmt(tf.from, { price: formatINR(p, { whole: true }) })}
                        </span>
                      )
                    }
                  />
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
      </section>
    );

  return (
    <div>
      <div className="border-ink flex items-end gap-4 border-b pb-3">
        <label htmlFor={searchId} className="sr-only">
          {tf.search}
        </label>
        <svg aria-hidden viewBox="0 0 24 24" className="mb-2 size-6 shrink-0 md:mb-3 md:size-7">
          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M15.5 15.5L21 21" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        <input
          id={searchId}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tf.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className="font-display placeholder:text-ink-3/60 md:text-display-m h-14 min-w-0 flex-1 bg-transparent text-[32px] outline-none md:h-20 [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ("")}
            className="micro text-ink-2 hover:bg-paper-3 mb-3 h-9 shrink-0 rounded-xs px-2 md:mb-5"
          >
            {tf.clear}
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="micro text-ink-2 tabular" aria-live="polite">
          <Odometer value={total} />{" "}
          <span>
            {total === 1 ? tf.oneResult.replace(/^1\s*/, "") : tf.results.replace("{n}", "").trim()}
          </span>
        </p>
        <div className="flex items-center gap-2">
          {active > 0 && (
            <button
              type="button"
              onClick={() => setF(EMPTY)}
              className="micro text-ink-2 decoration-rule-strong hover:decoration-exit h-9 rounded-xs px-2 underline underline-offset-4"
            >
              {tf.clear}
            </button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setSheet(true)}
            aria-haspopup="dialog"
          >
            {tf.showFilters}
            {active > 0 && (
              <span className="bg-exit ml-1 grid size-5 place-items-center font-mono text-[11px] text-white">
                {active}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <aside aria-label={tf.filters} className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24">{groups}</div>
        </aside>
        <div className="lg:col-span-9">
          {total === 0 ? (
            <EmptyState
              art={query ? "reel" : "projector"}
              title={query ? tf.noMatchTitle : tf.emptyTitle}
              body={query ? tf.noMatchBody : tf.emptyBody}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setF(EMPTY);
                    setQ("");
                  }}
                >
                  {tf.clear}
                </Button>
              }
              className="border-rule border"
            />
          ) : (
            <>
              {grid(now, tf.nowShowing)}
              {grid(soon, tf.comingSoon)}
            </>
          )}
        </div>
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={tf.filters}>
        {groups}
        <div className="border-rule bg-paper sticky bottom-0 -mx-5 mt-4 flex gap-3 border-t px-5 pt-4">
          <Button variant="ghost" className="flex-1" onClick={() => setF(EMPTY)}>
            {tf.clear}
          </Button>
          <Button variant="primary" className="flex-[2]" onClick={() => setSheet(false)}>
            {tf.hideFilters} · {total}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="py-5 first:pt-0">
      <legend className="micro text-ink-3 float-left mb-3 w-full">{label}</legend>
      <div className="clear-left flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
