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
import { Icon } from "../icons";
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
    <div className="flex flex-col">
      <Group label={tf.date}>
        {dates.map((d) => (
          <Chip
            key={d.key}
            selected={f.date === d.key}
            onClick={() => setF({ ...f, date: f.date === d.key ? null : d.key })}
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
        <h2 className="h2 flex items-baseline gap-2.5">
          {label}
          <span className="text-fg-3 text-[15px] font-[560] tabular-nums">{list.length}</span>
        </h2>
        <motion.ul
          layout={!still}
          className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 xl:grid-cols-4 2xl:grid-cols-5"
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
                        <span className="text-fg-2 mx-0.5 mt-1.5 block text-[13.5px] font-[560] tabular-nums">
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
      <div className="bg-fg/6 rim focus-within:bg-fg/10 flex h-14 items-center gap-3 rounded-full pr-2 pl-5 transition-[background-color,box-shadow] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-fg)] md:h-16 md:pl-6">
        <label htmlFor={searchId} className="sr-only">
          {tf.search}
        </label>
        <Icon name="search" className="text-fg-2 size-[22px] shrink-0" />
        <input
          id={searchId}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tf.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className="placeholder:text-fg-3 h-full min-w-0 flex-1 bg-transparent text-[17px] font-[500] outline-none md:text-[19px] [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ("")}
            className="bg-fg/10 hover:bg-fg/18 h-10 shrink-0 rounded-full px-4 text-[14px] font-[560] transition-colors md:h-12"
          >
            {tf.clear}
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="text-fg-2 flex gap-1 text-[15px] font-[560] tabular-nums" aria-live="polite">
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
              className="text-fg-2 hover:text-fg h-10 rounded-full px-3 text-[14.5px] font-[560] transition-colors"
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
              <span className="bg-amber text-amber-ink grid size-5 place-items-center rounded-full text-[12px] font-[700]">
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
              className="bg-bg-1 rim rounded-[22px]"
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
        <div className="sticky bottom-0 -mx-5 mt-4 flex gap-3 bg-[rgb(22_21_19/0.92)] px-5 pt-4 shadow-[0_-1px_0_var(--color-line)]">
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
    <fieldset className="py-4 first:pt-0">
      <legend className="text-fg-3 float-left mb-2.5 w-full text-[13.5px] font-[600]">
        {label}
      </legend>
      <div className="clear-left flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
