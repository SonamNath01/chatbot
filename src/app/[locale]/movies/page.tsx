import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { cinemas, filmIndex, films } from "@/components/site/data";
import { FilmBrowser } from "@/components/site/films/browser";
import { FilmBrowserSkeleton } from "@/components/site/films/skeleton";
import { Container, Page } from "@/components/site/page";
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
      <Container className="pt-10 md:pt-16">
        <p className="micro text-exit">{t.nav.films}</p>
        <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h1 className="font-display text-display-xl">{t.films.title}</h1>
          <p className="text-ink-2 max-w-sm md:pb-4 md:text-right">{t.films.lead}</p>
        </div>
        <div className="mt-10 md:mt-14">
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
  const [list, index, cins] = await Promise.all([films(), filmIndex(today), cinemas()]);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "Asia/Kolkata" });
  const dates = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(today, i);
    const d = new Date(`${key}T12:00:00+05:30`);
    return {
      key,
      label:
        i === 0
          ? t.films.today
          : i === 1
            ? t.films.tomorrow
            : `${t.days[d.getUTCDay()]} ${day.format(d)}`,
    };
  });
  return (
    <FilmBrowser
      films={list}
      index={index}
      dates={dates}
      cinemas={cins.map((c) => ({ id: c.id, label: c.city.name[locale] }))}
      t={t}
      locale={locale}
    />
  );
}
