import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { cinemas, filmIndex, films } from "@/components/site/data";
import { FilmBrowser } from "@/components/site/films/browser";
import { FilmBrowserSkeleton } from "@/components/site/films/skeleton";
import { filmFlags, liveTags } from "@/components/site/extras";
import { dayMonth, weekday } from "@/lib/catalog/format";
import { Container, Page, PageHead } from "@/components/site/page";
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
      <Container>
        <PageHead title={t.films.title} lead={t.films.lead} />
        <div className="mt-8 md:mt-10">
          <Suspense fallback={<FilmBrowserSkeleton />}>
            <Browser locale={locale} t={t} />
          </Suspense>
        </div>
      </Container>
    </Page>
  );
}

async function Browser({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const today = istDateKey();
  const [list, index, cins, flags, tags] = await Promise.all([
    films(),
    filmIndex(today),
    cinemas(),
    filmFlags(),
    liveTags(),
  ]);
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
      cities={Object.fromEntries(cins.map((c) => [c.city.slug, c.city.name[locale]]))}
      cinemas={cins.map((c) => ({ id: c.id, label: c.city.name[locale] }))}
      t={t}
      locale={locale}
    />
  );
}
