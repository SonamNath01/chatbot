"use client";
import { AnimatePresence, motion } from "motion/react";
import { useSearchParams } from "next/navigation";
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
import { dayMonth, inr } from "@/lib/catalog/format";
import { filmScore, matchScore, SEARCH_THRESHOLD } from "@/lib/catalog/search";
import { kidFriendly, underTwoHours, type DayPart, type FilmTag } from "@/lib/catalog/site-rules";
import { fmt, type Locale } from "@/lib/i18n";
import { ease, spring } from "@/lib/motion";
import { tr, type SiteMessages } from "@/messages/site";
import type { FilmIndex } from "../data";
import { RemindButton } from "../home/remind";
import { Icon } from "../icons";
import { QuickLook } from "./quick-look";
import { tagLabel, TagChip } from "./tags";

type Band = "low" | "mid" | "high";
type Access = "subtitles" | "wheelchair" | "audio" | "loop";
type Family = "kids" | "gujarati" | "short";
type L10n = Record<Locale, string>;
export type FilmFlags = Record<string, { audio: boolean; summary: L10n | null }>;

interface Filters {
  lang: string[];
  genre: string[];
  format: string[];
  part: DayPart[];
  date: string | null;
  cinema: string | null;
  price: Band | null;
  access: Access[];
  family: Family[];
}
const EMPTY: Filters = {
  lang: [],
  genre: [],
  format: [],
  part: [],
  date: null,
  cinema: null,
  price: null,
  access: [],
  family: [],
};
const PARTS: DayPart[] = ["morning", "afternoon", "evening", "night"];
const inBand = (p: number, b: Band) =>
  b === "low" ? p < 20000 : b === "mid" ? p >= 20000 && p < 35000 : p >= 35000;
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
const FILLER =
  /^((films?|movies?|shows?)\s+)?(with|by|of|starring|directed by)\s+|\s+(films?|movies?)$|\s+this week$|^(फ़िल्में?|ફિલ્મો?)\s+/gi;

/** A star or director the query names, if it matches a person better than any title. */
function findPerson(query: string, films: Film[]) {
  const q = query.replace(FILLER, "").trim();
  if (q.length < 3) return null;
  const people = new Set(
    films.flatMap((f) => [
      ...f.cast.map((c) => c.name),
      ...f.crew.filter((c) => c.job === "Director").map((c) => c.name),
    ]),
  );
  let best: { name: string; score: number } | null = null;
  for (const name of people) {
    const score = matchScore(q, [name]);
    if (score >= 0.8 && (!best || score > best.score)) best = { name, score };
  }
  if (!best || films.some((f) => filmScore(q, { ...f, cast: [] }) > best.score)) return null;
  return best.name;
}
const hasPerson = (f: Film, name: string) =>
  f.cast.some((c) => c.name === name) ||
  f.crew.some((c) => c.job === "Director" && c.name === name);

export function FilmBrowser({
  films,
  index,
  cinemas,
  dates,
  flags,
  tags,
  cities,
  t,
  locale,
}: {
  films: Film[];
  index: Record<string, FilmIndex>;
  cinemas: { id: string; label: string }[];
  dates: { key: string; dow: string; day: string; month: string }[];
  flags: FilmFlags;
  tags: Record<string, FilmTag[]>;
  cities: Record<string, string>;
  t: SiteMessages;
  locale: Locale;
}) {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const query = useDeferredValue(q.trim());
  const [f, setF] = useState<Filters>(EMPTY);
  const [tab, setTab] = useState<"now" | "soon">("now");
  const [sheet, setSheet] = useState(false);
  const [look, setLook] = useState<Film | null>(null);
  const still = useStillCut();
  const searchId = useId();
  const tf = t.films;
  const m = t.more.films;

  const languages = [...new Set(films.flatMap((x) => x.languages))].sort();
  const genres = [...new Set(films.flatMap((x) => x.genres))].sort();
  const formats = ["2d", "3d", "vistara", "rumble", "laser"].filter((x) =>
    films.some((y) => y.formats.includes(x as never)),
  );
  const person = query ? findPerson(query, films) : null;

  const minPrice = (film: Film) => {
    const mp = index[film.id]?.minPrice ?? {};
    const vals = f.date ? [mp[f.date]] : Object.values(mp);
    const ok = vals.filter((v): v is number => Number.isFinite(v));
    return ok.length ? Math.min(...ok) : null;
  };

  const scored = films
    .map((film) => ({
      film,
      score: person ? Number(hasPerson(film, person)) : query ? filmScore(query, film) : 1,
    }))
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
      if (film.status === "now_showing") {
        if (f.date && !idx?.dates.includes(f.date)) return false;
        if (
          f.part.length &&
          !f.part.some((p) =>
            f.date
              ? idx?.parts.includes(`${f.date}|${p}`)
              : idx?.parts.some((x) => x.endsWith(`|${p}`)),
          )
        )
          return false;
        if (f.cinema && !idx?.cinemas.includes(f.cinema)) return false;
        if (f.price) {
          const p = minPrice(film);
          if (p == null || !inBand(p, f.price)) return false;
        }
        if (f.access.includes("wheelchair") && !showing) return false;
        if (f.access.includes("loop") && !idx?.loop) return false;
      }
      if (f.access.includes("subtitles") && !idx?.subtitled) return false;
      if (f.access.includes("audio") && !flags[film.id]?.audio) return false;
      if (f.family.includes("kids") && !kidFriendly(film.certificate)) return false;
      if (f.family.includes("gujarati") && !film.languages.includes("Gujarati")) return false;
      if (f.family.includes("short") && !underTwoHours(film.runtimeMin)) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score);
  const now = scored.filter((r) => r.film.status === "now_showing").map((r) => r.film);
  const soon = scored.filter((r) => r.film.status === "coming_soon").map((r) => r.film);
  const list = tab === "now" ? now : soon;
  const sheetCount = f.genre.length + f.access.length + f.family.length + Number(!!f.cinema);
  const active = sheetCount + f.lang.length + f.format.length + f.part.length + Number(!!f.price);

  const bar = (
    <div className="no-scrollbar -mx-[var(--gutter)] flex items-center gap-2 overflow-x-auto px-[var(--gutter)] pb-1">
      <Button
        variant="outline"
        size="sm"
        onClick={() => setSheet(true)}
        aria-haspopup="dialog"
        className="shrink-0"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </svg>
        {m.moreFilters}
        {sheetCount > 0 && (
          <span className="bg-amber text-amber-ink grid size-5 place-items-center rounded-full text-[12px] font-[700]">
            {sheetCount}
          </span>
        )}
      </Button>
      <Divider />
      {languages.map((l) => (
        <Chip
          key={l}
          selected={f.lang.includes(l)}
          onClick={() => setF({ ...f, lang: toggle(f.lang, l) })}
        >
          {tr(t.langs, l)}
        </Chip>
      ))}
      <Divider />
      {formats.map((x) => (
        <Chip
          key={x}
          selected={f.format.includes(x)}
          onClick={() => setF({ ...f, format: toggle(f.format, x) })}
        >
          {t.formatNames[x as keyof typeof t.formatNames]}
        </Chip>
      ))}
      {tab === "now" && (
        <>
          <Divider />
          {PARTS.map((p) => (
            <Chip
              key={p}
              selected={f.part.includes(p)}
              onClick={() => setF({ ...f, part: toggle(f.part, p) })}
            >
              {m.dayParts[p]}
            </Chip>
          ))}
          <Divider />
          {(["low", "mid", "high"] as const).map((b) => (
            <Chip
              key={b}
              selected={f.price === b}
              onClick={() => setF({ ...f, price: f.price === b ? null : b })}
            >
              {tf.priceBands[b]}
            </Chip>
          ))}
        </>
      )}
    </div>
  );

  const more = (
    <div className="flex flex-col">
      <Group label={m.family}>
        {(["kids", "gujarati", "short"] as const).map((x) => (
          <Chip
            key={x}
            selected={f.family.includes(x)}
            onClick={() => setF({ ...f, family: toggle(f.family, x) })}
          >
            {m.familyOptions[x]}
          </Chip>
        ))}
      </Group>
      <Group label={tf.access}>
        {(["subtitles", "wheelchair", "audio", "loop"] as const).map((a) => (
          <Chip
            key={a}
            selected={f.access.includes(a)}
            onClick={() => setF({ ...f, access: toggle(f.access, a) })}
          >
            {a === "audio" ? m.audio : tf.accessOptions[a]}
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
    </div>
  );

  return (
    <div>
      <div className="bg-fg/6 rim focus-within:bg-fg/10 flex h-14 items-center gap-3 rounded-full ps-5 pe-2 transition-[background-color,box-shadow] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-fg)] md:h-16 md:ps-6">
        <label htmlFor={searchId} className="sr-only">
          {tf.search}
        </label>
        <Icon name="search" className="text-fg-2 size-[22px] shrink-0" />
        <input
          id={searchId}
          type="search"
          data-site-search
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
            className="bg-fg/10 hover:bg-fg/18 h-10 shrink-0 rounded-full px-4 text-[14px] font-[560] transition-colors active:scale-95 md:h-12"
          >
            {tf.clear}
          </button>
        )}
      </div>

      <div className="mt-6 flex items-end justify-between gap-4">
        <div role="tablist" aria-label={tf.title} className="bg-fg/6 rim flex rounded-full p-1">
          {(["now", "soon"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`tab-${k}`}
              aria-selected={tab === k}
              aria-controls="film-panel"
              onClick={() => setTab(k)}
              className={cn(
                "flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-[620] transition-colors md:h-11 md:px-5",
                tab === k ? "bg-fg text-bg" : "text-fg-2 hover:text-fg",
              )}
            >
              {m[k]}
              <span
                className={cn("text-[13px] tabular-nums", tab === k ? "text-bg/60" : "text-fg-3")}
              >
                {(k === "now" ? now : soon).length}
              </span>
            </button>
          ))}
        </div>
        <p
          className="text-fg-2 hidden gap-1 text-[15px] font-[560] tabular-nums sm:flex"
          aria-live="polite"
        >
          <Odometer value={list.length} />{" "}
          <span>
            {list.length === 1
              ? tf.oneResult.replace(/^1\s*/, "")
              : tf.results.replace("{n}", "").trim()}
          </span>
        </p>
      </div>

      {tab === "now" && (
        <div className="mt-5" role="group" aria-label={m.pickDay}>
          <ul className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] pb-1 md:gap-2.5">
            {dates.map((d, i) => {
              const on = f.date === d.key;
              return (
                <li key={d.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setF({ ...f, date: on ? null : d.key })}
                    className={cn(
                      "flex h-[76px] w-[64px] flex-col items-center justify-center rounded-[18px] transition-[background-color,color,transform] duration-300 active:scale-95 md:h-[82px] md:w-[72px]",
                      on ? "bg-fg text-bg" : "bg-fg/6 rim hover:bg-fg/12",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[12.5px] font-[600]",
                        on ? "text-bg/70" : i === 0 ? "text-amber" : "text-fg-3",
                      )}
                    >
                      {d.dow}
                    </span>
                    <span className="text-[24px] leading-none font-[760] [font-stretch:112%] tabular-nums">
                      {d.day}
                    </span>
                    <span className={cn("text-[12px] font-[560]", on ? "text-bg/70" : "text-fg-3")}>
                      {d.month}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <div className="min-w-0 flex-1">{bar}</div>
        {active > 0 && (
          <button
            type="button"
            onClick={() => setF({ ...EMPTY, date: f.date })}
            className="text-fg-2 hover:text-fg h-10 shrink-0 rounded-full px-3 text-[14.5px] font-[560] transition-colors"
          >
            {tf.clear}
          </button>
        )}
      </div>

      <div id="film-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-8">
        {person && (
          <h2 className="h2 mb-5" aria-live="polite">
            {fmt(m.people, { name: person })}
          </h2>
        )}
        {list.length === 0 ? (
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
          <motion.ul
            layout={!still}
            className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4 2xl:grid-cols-6"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {list.map((film) => {
                const p = minPrice(film);
                const tag = tags[film.id]?.[0];
                const lead = tags[film.id]?.find((x) => x.kind === "most_booked");
                return (
                  <motion.li
                    key={film.id}
                    layout={!still}
                    className="relative"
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
                      tag={
                        tag && (
                          <TagChip
                            tag={tag}
                            t={m}
                            cities={cities}
                            className="absolute start-2 top-2 z-[2] max-w-[calc(100%-56px)]"
                          />
                        )
                      }
                      extra={
                        film.status === "coming_soon" ? (
                          <span className="text-fg-2 mx-0.5 mt-1.5 block text-[13.5px] font-[560]">
                            {fmt(t.more.calendar.opens, {
                              date: dayMonth(film.releaseDate, locale),
                            })}
                          </span>
                        ) : (
                          <>
                            {p != null && (
                              <span className="text-fg-2 mx-0.5 mt-1.5 block text-[13.5px] font-[560] tabular-nums">
                                {fmt(tf.from, { price: inr(p) })}
                              </span>
                            )}
                            {lead && (
                              <span className="text-amber mx-0.5 mt-1 block truncate text-[13px] font-[600]">
                                {tagLabel(lead, m, cities)}
                              </span>
                            )}
                          </>
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setLook(film)}
                      aria-label={fmt(m.quickLook, { film: film.title })}
                      className="material text-fg hover:bg-fg/25 absolute end-2 top-2 z-[3] grid size-9 place-items-center rounded-full transition-[background-color,transform] active:scale-90"
                    >
                      <svg
                        aria-hidden
                        viewBox="0 0 24 24"
                        className="size-[18px]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <path d="M12 11v5M12 7.5v.5" />
                        <circle cx="12" cy="12" r="9" />
                      </svg>
                    </button>
                    {film.status === "coming_soon" && (
                      <RemindButton
                        filmId={film.id}
                        title={film.title}
                        t={t.home}
                        alert={t.more.alert}
                        locale={locale}
                        className="mt-2.5"
                      />
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={m.moreFilters}>
        {more}
        <div className="sticky bottom-0 -mx-5 mt-4 flex gap-3 bg-[rgb(22_21_19/0.92)] px-5 pt-4 shadow-[0_-1px_0_var(--color-line)]">
          <Button variant="ghost" className="flex-1" onClick={() => setF(EMPTY)}>
            {tf.clear}
          </Button>
          <Button variant="primary" className="flex-[2]" onClick={() => setSheet(false)}>
            {tf.hideFilters} · {list.length}
          </Button>
        </div>
      </Sheet>
      <QuickLook
        film={look}
        summary={look ? (flags[look.id]?.summary ?? null) : null}
        audio={!!(look && flags[look.id]?.audio)}
        onClose={() => setLook(null)}
        locale={locale}
        t={t}
      />
    </div>
  );
}

function Divider() {
  return <span aria-hidden className="bg-line-2 mx-1 h-6 w-px shrink-0" />;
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
