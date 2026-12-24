import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { cinemas, filmIndex, films } from "@/components/site/data";
import { FilmBrowser, type NextTimes } from "@/components/site/films/browser";
import { FilmBrowserSkeleton } from "@/components/site/films/skeleton";
import { filmFlags, liveTags } from "@/components/site/extras";
import { getShowtimes } from "@/lib/catalog";
import { dayMonth, time12, weekday } from "@/lib/catalog/format";
import { Page } from "@/components/site/page";
import { isLocale, type Locale } from "@/lib/i18n";
import { addDaysKey, istDateKey } from "@/lib/time";
import { getSiteMessages, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/movies">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.films.title, description: t.films.lead };
}

export default async function MoviesPage({ params }: PageProps<"/[locale]/movies">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  return (
    <Page>
      <Suspense fallback={<FilmBrowserSkeleton title={t.films.title} />}>
        <Browser locale={locale} t={t} />
      </Suspense>
    </Page>
  );
}

async function Browser({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const today = istDateKey();
  const [list, index, cins, flags, tags, shows] = await Promise.all([
    films(),
    filmIndex(today),
    cinemas(),
    filmFlags(),
    liveTags(),
    getShowtimes({ date: today, days: 7 }),
  ]);
  const next: NextTimes = {};
  for (const s of shows)
    if (!s.soldOut) (next[s.filmId] ??= []).push([s.id, s.dateKey, time12(s.startsAt), s.cinemaId]);
  const dates = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(today, i);
    return {
      key,
      dow: i === 0 ? t.films.today : weekday(key, locale),
      day: String(Number(key.slice(8))),
      month: dayMonth(key, locale).replace(/^\d+\s*/, ""),
    };
  });
  return (
    <FilmBrowser
      films={list}
      index={index}
      dates={dates}
      flags={Object.fromEntries(
        Object.values(flags).map((x) => [
          x.filmId,
          { audio: x.audioDescription, summary: x.summary },
        ]),
      )}
      tags={tags}
      next={next}
      cities={Object.fromEntries(cins.map((c) => [c.city.slug, c.city.name[locale]]))}
      cinemas={cins.map((c) => ({
        id: c.id,
        label: c.city.name[locale],
        slug: c.city.slug,
        name: c.name.replace(/^Max Cinema /, ""),
      }))}
      t={t}
      locale={locale}
    />
  );
}
