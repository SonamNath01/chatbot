"use client";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import type { Film } from "@/lib/catalog";
import { filmScore, matchScore, SEARCH_THRESHOLD } from "@/lib/catalog/search";
import { kidFriendly, underTwoHours, type DayPart, type FilmTag } from "@/lib/catalog/site-rules";
import { fmt, type Locale } from "@/lib/i18n";
import { tr, type SiteMessages } from "@/messages/site";
import type { FilmIndex } from "../data";
import { Icon } from "../icons";
import { QuickLook } from "./quick-look";
import { FilmWall } from "./wall";

type Band = "low" | "mid" | "high";
type Access = "subtitles" | "wheelchair" | "audio" | "loop";
type Family = "kids" | "gujarati" | "short";
type L10n = Record<Locale, string>;
/** Bookable shows per film over the next week: id, day, time, cinema. */
export type NextTimes = Record<string, [id: string, day: string, time: string, cinema: string][]>;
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
  next,
  cities,
  t,
  locale,
}: {
  films: Film[];
  index: Record<string, FilmIndex>;
  cinemas: { id: string; label: string; slug: string; name: string }[];
  dates: { key: string; dow: string; day: string; month: string }[];
  flags: FilmFlags;
  tags: Record<string, FilmTag[]>;
  next: NextTimes;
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
  const active =
    f.genre.length +
    f.access.length +
    f.family.length +
    Number(!!f.cinema) +
    f.lang.length +
    f.format.length +
    f.part.length +
    Number(!!f.price);
  const count = list.length === 1 ? tf.oneResult : fmt(tf.results, { n: list.length });

  const more = (
    <div className="flex flex-col">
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
      {tab === "now" && (
        <>
          <Group label={m.timeOfDay}>
            {PARTS.map((p) => (
              <Chip
                key={p}
                selected={f.part.includes(p)}
                onClick={() => setF({ ...f, part: toggle(f.part, p) })}
              >
                {m.dayParts[p]}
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
        </>
      )}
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
    </div>
  );

  const dayLine = tab === "now" && (
    <ul
      aria-label={m.pickDay}
      className="no-scrollbar relative -mx-[var(--gutter)] flex gap-1 overflow-x-auto px-[calc(var(--gutter)-10px)] lg:mx-0 lg:px-0"
    >
      {dates.map((d) => {
        const on = f.date === d.key;
        return (
          <li key={d.key}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => setF({ ...f, date: on ? null : d.key })}
              className="text-fg-2 hover:text-fg aria-pressed:text-fg group flex h-12 items-center gap-1.5 px-2.5 text-[15px] font-[580] whitespace-nowrap transition-colors"
            >
              <i
                aria-hidden
                className="group-aria-pressed:bg-amber h-1 w-0 rounded-full transition-[width,background-color] duration-300 group-aria-pressed:me-1 group-aria-pressed:w-4 group-aria-pressed:shadow-[0_5px_12px_-1px_rgb(243_182_91/0.55)]"
              />
              {d.dow}
              <span className="tabular-nums">{d.day}</span>
              <span className="sr-only">{d.month}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div>
      <div className="gutter flex flex-col gap-x-12 gap-y-6 pt-8 md:flex-row md:items-end md:justify-between md:pt-12">
        <h1 className="unsqueeze font-display text-display-xl">{tf.title}</h1>
        <div className="border-line-2 focus-within:border-fg flex h-14 items-center gap-3 border-b transition-colors md:w-[min(46vw,620px)]">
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
            className="placeholder:text-fg-3 h-full min-w-0 flex-1 bg-transparent text-[18px] font-[520] outline-none md:text-[21px] [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              className="text-fg-2 hover:text-fg h-11 shrink-0 px-2 text-[14.5px] font-[580] transition-colors"
            >
              {tf.clear}
            </button>
          )}
        </div>
      </div>

      <div className="gutter mt-5 flex flex-wrap items-center gap-x-8 lg:mt-7">
        <div role="tablist" aria-label={tf.title} className="flex gap-5 sm:gap-6">
          {(["now", "soon"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`tab-${k}`}
              aria-selected={tab === k}
              aria-controls="film-panel"
              onClick={() => setTab(k)}
              className="text-fg-3 hover:text-fg aria-selected:text-fg h-12 text-[17px] font-[660] [font-stretch:106%] transition-colors"
            >
              {m[k]}
              <span className="text-fg-3 ms-1.5 text-[14px] font-[560] tabular-nums">
                {(k === "now" ? now : soon).length}
              </span>
            </button>
          ))}
        </div>
        <div className="order-3 min-w-0 max-lg:basis-full lg:order-none lg:mx-auto">{dayLine}</div>
        <div className="ms-auto flex items-center gap-1 lg:ms-0">
          {active > 0 && (
            <button
              type="button"
              onClick={() => setF({ ...EMPTY, date: f.date })}
              className="text-fg-2 hover:text-fg h-12 px-3 text-[14.5px] font-[580] transition-colors max-sm:hidden"
            >
              {tf.clear}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-haspopup="dialog"
            className="-me-2 flex h-12 items-center gap-2.5 px-2 text-[15px] font-[620]"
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
            <span className="max-sm:sr-only">{tf.filters}</span>
            {active > 0 && (
              <span className="bg-amber text-amber-ink grid size-5 place-items-center rounded-full text-[12px] font-[700]">
                {active}
              </span>
            )}
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {count}
      </p>

      <div id="film-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-3 lg:mt-5">
        {person && (
          <h2 className="h2 gutter mb-5" aria-live="polite">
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
          />
        ) : (
          <FilmWall
            key={tab}
            films={list.map((film) => ({
              film,
              price: minPrice(film),
              tags: tags[film.id] ?? [],
              times: (next[film.id] ?? []).filter(
                ([, day, , cinema]) =>
                  (!f.date || day === f.date) && (!f.cinema || cinema === f.cinema),
              ),
            }))}
            today={dates[0].key}
            days={dates}
            cinemas={cinemas}
            cities={cities}
            onLook={setLook}
            t={t}
            locale={locale}
          />
        )}
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={tf.filters}>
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
