"use client";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { fmtRuntime } from "@/components/poster/film-card";
import { Poster } from "@/components/poster/poster";
import { cn } from "@/components/ui/cn";
import type { Film } from "@/lib/catalog";
import { dayMonth, inr } from "@/lib/catalog/format";
import type { FilmTag } from "@/lib/catalog/site-rules";
import { fmt, type Locale } from "@/lib/i18n";
import { tr, type SiteMessages } from "@/messages/site";
import { useCity } from "../city";
import { RemindButton } from "../home/remind";
import type { NextTimes } from "./browser";
import { tagLabel } from "./tags";
import "./wall.css";

interface WallFilm {
  film: Film;
  price: number | null;
  tags: FilmTag[];
  times: NextTimes[string];
}

const onResize = (cb: () => void) => {
  addEventListener("resize", cb);
  return () => removeEventListener("resize", cb);
};
const perRow = () => (innerWidth < 1240 ? 6 : innerWidth < 1500 ? 7 : innerWidth < 2100 ? 8 : 10);

/** Splits films into rows of nearly equal length, so every row runs wall to wall. */
export function rowsOf<T>(items: T[], per: number) {
  const n = Math.max(1, Math.round(items.length / per));
  return Array.from({ length: n }, (_, i) =>
    items.slice(Math.round((i * items.length) / n), Math.round(((i + 1) * items.length) / n)),
  );
}

/**
 * The lobby wall. Point at a poster and it opens into its still with the next times, while its colours
 * fall on the posters around it. On touch screens it is one strip of posters with the times beside them.
 */
export function FilmWall({
  films,
  today,
  days,
  cinemas,
  cities,
  onLook,
  t,
  locale,
}: {
  films: WallFilm[];
  today: string;
  days: { key: string; dow: string }[];
  cinemas: { id: string; slug: string; name: string }[];
  cities: Record<string, string>;
  onLook: (film: Film) => void;
  t: SiteMessages;
  locale: Locale;
}) {
  const [lit, setLit] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const cols = useSyncExternalStore(onResize, perRow, () => 7);
  const city = useCity();
  const soon = films[0]?.film.status === "coming_soon";
  const rows = rowsOf(films, soon ? 4 : cols);
  const at = rows.flatMap((r, y) =>
    r.map((x, i) => ({ id: x.film.id, x: (i + 0.5) / r.length, y })),
  );
  const src = at.find((a) => a.id === lit);
  const light = films.find((x) => x.film.id === lit)?.film.palette.accent;
  const show = (id: string) => {
    setLit(id);
    setSeen((s) => (s.has(id) ? s : new Set(s).add(id)));
  };
  const place = new Map(cinemas.map((c) => [c.id, c]));
  const m = t.more.films;

  return (
    <div
      className="lobby"
      data-lit={src ? "" : undefined}
      style={{ "--c": light ?? "#8a8070" } as React.CSSProperties}
      onPointerLeave={() => setLit(null)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setLit(null)}
    >
      {rows.map((row, y) => {
        const wide = row.length <= 4;
        return (
          <ul key={y} className="lobby-row" style={{ "--n": row.length } as React.CSSProperties}>
            {row.map(({ film, price, tags, times }, i) => {
              const on = lit === film.id;
              const near = src
                ? Math.max(
                    0,
                    1 - Math.hypot((src.x - (i + 0.5) / row.length) * 2, (src.y - y) * 0.42),
                  )
                : 0;
              const local = locale !== "en" ? film.titleLocal[locale] : undefined;
              const title = local ?? film.title;
              const own = [...times]
                .sort(
                  (a, b) =>
                    Number(place.get(b[3])?.slug === city) - Number(place.get(a[3])?.slug === city),
                )
                .slice(0, 3);
              const tag = tags.find((x) => x.kind === "most_booked") ?? tags[0];
              return (
                <li
                  key={film.id}
                  className={cn("tile", wide && "tile-wide")}
                  data-on={on || undefined}
                  style={{ "--near": near.toFixed(3) } as React.CSSProperties}
                  onPointerEnter={(e) => e.pointerType === "mouse" && show(film.id)}
                  onFocus={() => show(film.id)}
                >
                  <Link
                    href={`/${locale}/movies/${film.slug}`}
                    aria-label={film.title}
                    className="tile-art"
                  >
                    <Poster
                      film={film}
                      alt=""
                      className="tile-poster aspect-auto!"
                      sizes="(min-width: 1024px) 18vw, 120px"
                      priority={y === 0 && i < 4}
                    />
                    {(wide || seen.has(film.id)) && film.backdropUrl && (
                      <Image
                        src={film.backdropUrl}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 40vw, 1px"
                        className="tile-still"
                      />
                    )}
                    <span aria-hidden className="tile-light" />
                    <span aria-hidden className="tile-name">
                      {title}
                    </span>
                  </Link>
                  <div className="tile-body">
                    {tag && (
                      <p className="text-amber text-[13.5px] font-[620]">
                        {tagLabel(tag, m, cities)}
                      </p>
                    )}
                    <p className="tile-title">{title}</p>
                    <p className="text-fg-2 text-[14px]">
                      {film.certificate} · {fmtRuntime(film.runtimeMin)} ·{" "}
                      {film.languages.map((l) => tr(t.langs, l)).join(", ") ||
                        tr(t.langs, film.originalLanguage)}
                      {price != null && (
                        <span className="whitespace-nowrap">
                          {" "}
                          · {fmt(t.films.from, { price: inr(price) })}
                        </span>
                      )}
                    </p>
                    {soon ? (
                      <p className="mt-2 flex flex-wrap items-center gap-3 text-[15px] font-[600]">
                        {fmt(t.more.calendar.opens, { date: dayMonth(film.releaseDate, locale) })}
                      </p>
                    ) : null}
                    <div className="tile-times">
                      {own.map(([id, day, time, cinema]) => (
                        <Link
                          key={id}
                          href={`/${locale}/book/${id}`}
                          aria-label={`${day === today ? "" : `${days.find((d) => d.key === day)?.dow} `}${time}, ${place.get(cinema)?.name}`}
                          className="tile-time"
                        >
                          <b>
                            {day !== today && `${days.find((d) => d.key === day)?.dow} `}
                            {time}
                          </b>
                          <span>{place.get(cinema)?.name}</span>
                        </Link>
                      ))}
                      {soon && film.releaseDate > today && (
                        <RemindButton
                          filmId={film.id}
                          title={film.title}
                          t={t.home}
                          alert={t.more.alert}
                          locale={locale}
                          className="h-11! max-[600px]:w-11"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onLook(film)}
                        aria-label={fmt(m.quickLook, { film: film.title })}
                        className="tile-look"
                      >
                        <svg
                          aria-hidden
                          viewBox="0 0 24 24"
                          className="size-[20px]"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        >
                          <path d="M12 11v5M12 7.5v.5" />
                          <circle cx="12" cy="12" r="9" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        );
      })}
    </div>
  );
}
