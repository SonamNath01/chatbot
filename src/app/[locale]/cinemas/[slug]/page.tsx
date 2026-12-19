import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { cinema as getCinema, cinemas, films } from "@/components/site/data";
import { ShowtimesMatrix } from "@/components/site/film/showtimes";
import { directionsUrl } from "@/components/site/gujarat-map";
import { Container, Page } from "@/components/site/page";
import { buildDays } from "@/components/site/schedule";
import { Skeleton } from "@/components/ui/skeleton";
import { type Cinema, getShowtimes } from "@/lib/catalog";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { istDateKey, istTime12 } from "@/lib/time";
import type { FilmFormat } from "@/lib/types";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

export async function generateStaticParams() {
  return (await cinemas()).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/cinemas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCinema(slug);
  return c ? { title: `${c.name}, ${c.city.name.en}`, description: c.address } : {};
}

export default function CinemaPage({ params }: PageProps<"/[locale]/cinemas/[slug]">) {
  return (
    <Page>
      <Suspense fallback={<CinemaSkeleton />}>
        <CinemaBody params={params} />
      </Suspense>
    </Page>
  );
}

async function CinemaBody({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [c, t] = await Promise.all([getCinema(slug), getSiteMessages(locale)]);
  if (!c) notFound();
  const seats = new Intl.NumberFormat("en-IN");
  const formats = [...new Set(c.screens.flatMap((s) => s.formats))] as FilmFormat[];
  const block = (title: string, body: React.ReactNode) => (
    <div className="border-rule border-t pt-5">
      <h2 className="micro text-ink-3">{title}</h2>
      <div className="text-ink mt-3">{body}</div>
    </div>
  );
  return (
    <Container className="pt-6 md:pt-10">
      <nav aria-label="Breadcrumb" className="micro text-ink-3 flex items-center gap-2">
        <Link href={`/${locale}/cinemas`} className="hover:text-ink">
          {t.cinemas.allCinemas}
        </Link>
        <span aria-hidden>/</span>
        <span aria-current="page" className="text-ink">
          {c.city.name[locale]}
        </span>
      </nav>

      <div className="mt-8 grid gap-10 md:mt-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="micro text-exit">
            {c.shortCode} · {c.name}
          </p>
          <h1 className="font-display text-display-xl mt-4">{c.city.name[locale]}</h1>
          <p className="text-body-l text-ink-2 mt-4 max-w-lg">{c.address}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={directionsUrl(c.lat, c.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-ink text-paper hover:bg-ink-2 inline-flex h-11 items-center gap-2 rounded-xs px-5 text-[15px] font-medium transition-colors"
            >
              {t.cinemas.directions} ↗
            </a>
            <a
              href={`tel:${c.phone.replace(/\s/g, "")}`}
              className="border-ink hover:bg-ink hover:text-paper inline-flex h-11 items-center gap-2 rounded-xs border px-5 font-mono text-[14px] transition-colors"
            >
              {c.phone}
            </a>
          </div>
        </div>
        <div aria-hidden className="hidden items-end justify-end lg:col-span-5 lg:flex">
          <span className="font-mono text-[160px] leading-none font-medium tracking-tight text-transparent [-webkit-text-stroke:1px_var(--color-ink)]">
            {c.shortCode}
          </span>
        </div>
      </div>

      <div className="mt-14 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-4">
        {block(
          t.cinemas.hours,
          <p className="tabular font-mono">{fmt(t.footer.open, c.openingHours)}</p>,
        )}
        {block(t.cinemas.parking, <p>{tr(t.data, c.parking)}</p>)}
        {block(t.cinemas.fnb, <p>{tr(t.data, c.fnbNote)}</p>)}
        {block(
          t.cinemas.access,
          <ul className="space-y-1">
            {c.accessibility.map((a) => (
              <li key={a}>{tr(t.data, a)}</li>
            ))}
          </ul>,
        )}
      </div>

      <section aria-labelledby="screens" className="mt-16 md:mt-24">
        <div className="flex items-end justify-between gap-4">
          <h2 id="screens" className="font-display text-display-m">
            {t.cinemas.screensTitle}
          </h2>
          <p className="micro text-ink-3 tabular">
            {fmt(t.cinemas.screens, { n: c.screens.length })} ·{" "}
            {fmt(t.cinemas.seats, {
              n: seats.format(c.screens.reduce((a, s) => a + s.capacity, 0)),
            })}
          </p>
        </div>
        <ul className="border-rule bg-rule mt-6 grid gap-px border-y sm:grid-cols-2 lg:grid-cols-3">
          {c.screens.map((s) => (
            <li key={s.id} className="bg-paper flex items-start justify-between gap-4 py-5 sm:px-5">
              <div>
                <p className="micro text-ink-3 tabular">SCR {String(s.number).padStart(2, "0")}</p>
                <p className="font-display mt-1 text-[26px] leading-tight">{s.name}</p>
                <p className="micro text-ink-2 mt-2">
                  {s.formats.map((f) => t.formatNames[f]).join(" · ")}
                </p>
              </div>
              <div className="text-right">
                <p className="tabular font-mono text-[15px]">{seats.format(s.capacity)}</p>
                {s.isPremium && <p className="micro text-exit mt-1">{t.cinemas.premium}</p>}
              </div>
            </li>
          ))}
        </ul>
        <ul className="mt-6 flex flex-wrap gap-1.5">
          {formats
            .filter((f) => f !== "2d")
            .map((f) => (
              <li key={f} className="micro bg-ink text-paper rounded-xs px-2 py-1">
                {t.formatNames[f]}
              </li>
            ))}
          {c.amenities.map((a) => (
            <li key={a} className="micro border-rule-strong text-ink-2 rounded-xs border px-2 py-1">
              {tr(t.data, a)}
            </li>
          ))}
        </ul>
      </section>

      <section
        id="schedule"
        aria-labelledby="schedule-title"
        className="mt-20 scroll-mt-24 md:mt-32"
      >
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <Schedule cinema={c} locale={locale} t={t} />
        </Suspense>
      </section>
    </Container>
  );
}

async function Schedule({
  cinema,
  locale,
  t,
}: {
  cinema: Cinema;
  locale: Locale;
  t: SiteMessages;
}) {
  await connection();
  const today = istDateKey();
  const [shows, list] = await Promise.all([
    getShowtimes({ cinemaId: cinema.id, date: today, days: 7 }),
    films(),
  ]);
  const byId = new Map(list.map((f) => [f.id, f]));
  const days = buildDays(today, shows, locale, t, (s) => {
    const f = byId.get(s.filmId)!;
    return {
      id: f.id,
      href: `/${locale}/movies/${f.slug}`,
      title: f.title,
      name:
        (locale !== "en" && f.titleLocal[locale]) ||
        f.genres.map((g) => tr(t.genres, g)).join(" / "),
      citySlug: "",
      sub: `${f.certificate} · ${tr(t.langs, s.language)}`,
    };
  });
  return (
    <ShowtimesMatrix
      days={days}
      t={t}
      locale={locale}
      updated={istTime12(new Date())}
      title={
        <h2 id="schedule-title" className="font-display text-display-l">
          {t.cinemas.schedule}
        </h2>
      }
    />
  );
}

function CinemaSkeleton() {
  return (
    <Container className="pt-6 md:pt-10" aria-busy="true">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-12 h-3 w-48" />
      <Skeleton className="mt-4 h-24 w-3/5 md:h-36" />
      <Skeleton className="mt-4 h-6 w-2/5" />
      <div className="mt-14 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    </Container>
  );
}
