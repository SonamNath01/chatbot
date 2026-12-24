"use client";
import Link from "next/link";
import { fmtRuntime } from "@/components/poster/film-card";
import { Poster } from "@/components/poster/poster";
import { Sheet } from "@/components/ui/dialog";
import { trailerEmbedUrl } from "@/lib/catalog/urls";
import type { Film } from "@/lib/catalog";
import { dayMonth } from "@/lib/catalog/format";
import { fmt, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { tr, type SiteMessages } from "@/messages/site";
import { Icon } from "../icons";
import { TrailerButton } from "../trailer";
import { RemindButton } from "../home/remind";

type L10n = Record<Locale, string>;

/** Film detail sheet: poster, trailer, short summary, cast, certificate, languages, formats, rating. */
export function QuickLook({
  film,
  summary,
  audio,
  onClose,
  locale,
  t,
}: {
  film: Film | null;
  summary: L10n | null;
  audio: boolean;
  onClose: () => void;
  locale: Locale;
  t: SiteMessages;
}) {
  const m = t.more.films;
  if (!film) return null;
  const trailer = trailerEmbedUrl(film.trailerUrl);
  const directors = film.crew.filter((c) => c.job === "Director").map((c) => c.name);
  const soon = film.status === "coming_soon";
  const facts: [string, string][] = [
    [t.film.certificate, film.certificate],
    [t.film.runtime, fmtRuntime(film.runtimeMin)],
    [t.film.languages, film.languages.map((l) => tr(t.langs, l)).join(", ")],
    [t.film.formats, film.formats.map((x) => t.formatNames[x]).join(" · ")],
    ...(film.rating ? [[t.film.rating, `${film.rating}%`] as [string, string]] : []),
    ...(directors.length ? [[m.director, directors.join(", ")] as [string, string]] : []),
  ];
  return (
    <Sheet open onClose={onClose} title={fmt(m.quickLook, { film: film.title })} hideTitle>
      <div className="grid grid-cols-[96px_1fr] gap-4">
        <Poster film={film} alt="" className="rounded-[12px]" sizes="96px" />
        <div className="min-w-0">
          <h2 className="text-[22px] leading-[1.05] font-[760] tracking-[-0.02em] text-balance [font-stretch:115%]">
            {film.title}
          </h2>
          <p className="text-fg-3 mt-1.5 text-[13.5px]">
            {soon
              ? fmt(t.more.calendar.opens, { date: dayMonth(film.releaseDate, locale) })
              : film.genres
                  .slice(0, 3)
                  .map((g) => tr(t.genres, g))
                  .join(", ")}
          </p>
          {audio && <p className="text-sage mt-2 text-[13.5px] font-[600]">{m.audio}</p>}
        </div>
      </div>
      <h3 className="text-fg-3 mt-5 text-[13.5px] font-[600]">{m.summary}</h3>
      <p className="text-fg-2 mt-1 text-[15.5px] leading-relaxed">
        {summary?.[locale] ?? film.synopsis[locale]}
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-fg-3 text-[13px]">{k}</dt>
            <dd className="text-[14.5px] font-[580]">{v}</dd>
          </div>
        ))}
      </dl>
      {film.cast.length > 0 && (
        <>
          <h3 className="text-fg-3 mt-5 text-[13.5px] font-[600]">{m.cast}</h3>
          <p className="mt-1 text-[14.5px] leading-relaxed">
            {film.cast
              .slice(0, 6)
              .map((c) => c.name)
              .join(", ")}
          </p>
        </>
      )}
      <div className="mt-6 flex flex-wrap gap-3 pb-1">
        {soon && film.releaseDate > istDateKey() ? (
          <RemindButton
            filmId={film.id}
            title={film.title}
            t={t.home}
            alert={t.more.alert}
            locale={locale}
          />
        ) : (
          <Link
            href={`/${locale}/movies/${film.slug}#showtimes`}
            className="bg-fg flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-[620] text-[#0d0c0b] transition-[background-color,transform] hover:bg-white active:scale-[0.96]"
          >
            <Icon name="ticket" className="size-[18px]" />
            {m.book}
          </Link>
        )}
        {trailer && (
          <TrailerButton
            embed={trailer}
            label={`${film.title} · ${t.film.trailer}`}
            close={t.film.trailerStop}
            className="bg-fg/10 hover:bg-fg/18 flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-[620] transition-[background-color,transform] active:scale-[0.96]"
          >
            <Icon name="play" className="size-[18px]" />
            {t.film.trailer}
          </TrailerButton>
        )}
        <Link
          href={`/${locale}/movies/${film.slug}`}
          className="text-fg-2 hover:text-fg flex h-11 items-center px-2 text-[15px] font-[600] transition-colors"
        >
          {m.fullDetails}
        </Link>
      </div>
    </Sheet>
  );
}
