import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, ViewTransition } from "react";
import { fmtRuntime, Poster } from "@/components/poster";
import { cinemas, film as getFilm, filmLanguages, films } from "@/components/site/data";
import { ShowtimesMatrix } from "@/components/site/film/showtimes";
import { Trailer } from "@/components/site/film/trailer";
import { NotifyForm } from "@/components/site/home/notify-form";
import { Container, Page } from "@/components/site/page";
import { buildDays } from "@/components/site/schedule";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { type Film, getShowtimes } from "@/lib/catalog";
import { fmt, INTL_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { istDateKey, istTime12 } from "@/lib/time";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

export async function generateStaticParams() {
  return (await films()).map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/movies/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const f = await getFilm(slug);
  if (!f || !isLocale(locale)) return {};
  return { title: f.title, description: f.synopsis[locale] };
}

export default function FilmPage({ params }: PageProps<"/[locale]/movies/[slug]">) {
  return (
    <Page>
      <Suspense fallback={<FilmSkeleton />}>
        <FilmBody params={params} />
      </Suspense>
    </Page>
  );
}

async function FilmBody({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [f, t] = await Promise.all([getFilm(slug), getSiteMessages(locale)]);
  if (!f) notFound();
  const langs = await filmLanguages(f.id);
  const local = locale !== "en" ? f.titleLocal[locale] : undefined;
  const date = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const tagline = tr(t.data, f.tagline);
  const soon = f.status === "coming_soon";
  const facts: [string, React.ReactNode][] = [
    [t.film.runtime, fmtRuntime(f.runtimeMin)],
    [
      t.film.certificate,
      <span key="c" className="border border-current px-1.5 py-0.5">
        {f.certificate}
      </span>,
    ],
    [
      t.film.languages,
      langs
        .map(
          (l) =>
            `${tr(t.langs, l.language)}${l.dubbed ? ` (${t.film.dubbed})` : ""}${l.subtitles ? ` · ${fmt(t.film.subtitles, { lang: tr(t.langs, l.subtitles) })}` : ""}`,
        )
        .join(", "),
    ],
    [t.film.formats, f.formats.map((x) => t.formatNames[x]).join(" · ")],
    [
      soon ? t.film.releases : t.film.released,
      date.format(new Date(`${f.releaseDate}T12:00:00+05:30`)),
    ],
    ...(f.rating ? [[t.film.rating, `${f.rating}%`] as [string, string]] : []),
  ];

  return (
    <Container className="pt-6 md:pt-10">
      <nav aria-label="Breadcrumb" className="micro text-ink-3 flex items-center gap-2">
        <Link href={`/${locale}/movies`} className="hover:text-ink">
          {t.film.allFilms}
        </Link>
        <span aria-hidden>/</span>
        <span aria-current="page" className="text-ink">
          {f.title}
        </span>
      </nav>

      <div className="mt-6 grid gap-8 md:mt-10 md:grid-cols-12 md:gap-10">
        <div className="md:col-span-4 lg:col-span-4">
          <ViewTransition name={`poster-${f.slug}`} share="morph" default="none">
            <Poster film={f} alt={f.title} className="shadow-lift w-full max-w-[420px]" />
          </ViewTransition>
        </div>
        <div className="flex flex-col md:col-span-8 lg:col-span-7 lg:col-start-6">
          <p className="micro text-exit flex flex-wrap gap-x-3">
            <span>{soon ? t.films.comingSoon : t.films.nowShowing}</span>
            {f.isReRelease && <span>· {t.film.reRelease}</span>}
          </p>
          <h1 className="font-display text-display-xl mt-4">{f.title}</h1>
          {local && <p className="text-title text-ink-3 mt-2">{local}</p>}
          <p className="font-display mt-6 max-w-xl text-[26px] leading-snug italic md:text-[30px]">
            {tagline}
          </p>
          <dl className="border-rule mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t pt-6 sm:grid-cols-3">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="micro text-ink-3">{k}</dt>
                <dd className="text-ink tabular mt-1.5 font-mono text-[14px]">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap gap-2">
            {f.genres.map((g) => (
              <span
                key={g}
                className="micro border-rule-strong text-ink-2 rounded-xs border px-2.5 py-1.5"
              >
                {tr(t.genres, g)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-16 md:mt-24">
        <Trailer
          palette={f.palette}
          label={`${f.title}: ${tagline}`}
          play={t.film.trailer}
          stop={t.film.trailerStop}
          note={t.film.trailerNote}
          teaser={{
            lines: tagline.split(/(?<=[.।])\s+/).filter(Boolean),
            title: f.title,
            sub: `${f.certificate} · ${f.formats.map((x) => t.formatNames[x]).join(" · ")}`,
          }}
        />
      </div>

      <div className="mt-16 grid gap-12 md:mt-24 md:grid-cols-12">
        <section aria-labelledby="story" className="md:col-span-6">
          <h2 id="story" className="micro text-ink-3">
            {t.film.synopsis}
          </h2>
          <p
            className={cn(
              "text-body-l text-ink mt-4 leading-relaxed",
              locale === "en" &&
                "first-letter:font-display first-letter:float-left first-letter:mr-2 first-letter:text-[64px] first-letter:leading-[0.85]",
            )}
          >
            {f.synopsis[locale]}
          </p>
        </section>
        <section
          aria-label={`${t.film.cast}, ${t.film.crew}`}
          className="grid grid-cols-2 gap-8 md:col-span-5 md:col-start-8"
        >
          <Credits title={t.film.cast} rows={f.cast.map((c) => [c.name, c.role])} />
          <Credits title={t.film.crew} rows={f.crew.map((c) => [c.name, c.job])} />
        </section>
      </div>

      <section
        id="showtimes"
        aria-labelledby="showtimes-title"
        className="mt-20 scroll-mt-24 md:mt-32"
      >
        {soon ? (
          <div className="border-ink grid gap-6 border-t pt-8 md:grid-cols-12">
            <h2 id="showtimes-title" className="font-display text-display-m md:col-span-5">
              {t.film.showtimes}
            </h2>
            <div className="md:col-span-6 md:col-start-7">
              <p className="text-ink-2">{t.film.comingSoonBody}</p>
              <NotifyForm filmId={f.id} t={t.home} />
            </div>
          </div>
        ) : (
          <Suspense fallback={<MatrixSkeleton />}>
            <Showtimes film={f} locale={locale} t={t} />
          </Suspense>
        )}
      </section>
    </Container>
  );
}

function FilmSkeleton() {
  return (
    <Container className="pt-6 md:pt-10" aria-busy="true">
      <Skeleton className="h-3 w-40" />
      <div className="mt-6 grid gap-8 md:mt-10 md:grid-cols-12 md:gap-10">
        <Skeleton className="aspect-[2/3] w-full max-w-[420px] md:col-span-4" />
        <div className="md:col-span-8 lg:col-span-7 lg:col-start-6">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-4 h-24 w-4/5 md:h-36" />
          <Skeleton className="mt-6 h-8 w-3/5" />
          <div className="border-rule mt-10 grid grid-cols-2 gap-6 border-t pt-6 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i}>
                <Skeleton className="h-3 w-16" />
                <Skeleton className="mt-2 h-4 w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Container>
  );
}

function Credits({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div>
      <h2 className="micro text-ink-3">{title}</h2>
      <ul className="mt-4 space-y-3">
        {rows.map(([name, role]) => (
          <li key={name + role}>
            <span className="block font-medium">{name}</span>
            <span className="micro text-ink-3">{role}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function Showtimes({ film, locale, t }: { film: Film; locale: Locale; t: SiteMessages }) {
  await connection();
  const today = istDateKey();
  const [shows, cins] = await Promise.all([
    getShowtimes({ filmId: film.id, date: today, days: 7 }),
    cinemas(),
  ]);
  const byId = new Map(cins.map((c) => [c.id, c]));
  const days = buildDays(today, shows, locale, t, (s) => {
    const c = byId.get(s.cinemaId)!;
    return {
      id: c.id,
      href: `/${locale}/cinemas/${c.slug}`,
      title: c.city.name[locale],
      name: c.name,
      citySlug: c.city.slug,
      sub: `${c.shortCode} · ${tr(t.langs, s.language)}`,
    };
  });
  return (
    <ShowtimesMatrix
      days={days}
      t={t}
      locale={locale}
      updated={istTime12(new Date())}
      title={
        <div>
          <h2 id="showtimes-title" className="font-display text-display-l">
            {t.film.showtimes}
          </h2>
          <p className="text-ink-2 mt-3 max-w-lg">{t.film.showtimesLead}</p>
        </div>
      }
    />
  );
}

function MatrixSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="h-16 w-64" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      <div className="border-rule mt-8 flex gap-px border-y">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-24 flex-1 rounded-none" />
        ))}
      </div>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="border-rule grid gap-4 border-b py-7 md:grid-cols-12">
          <Skeleton className="h-9 w-40 md:col-span-3" />
          <div className="flex flex-wrap gap-2.5 md:col-span-8 md:col-start-5">
            {Array.from({ length: 5 }, (_, j) => (
              <Skeleton key={j} className="h-[62px] w-[104px]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
