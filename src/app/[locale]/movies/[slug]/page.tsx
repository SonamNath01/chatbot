import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, ViewTransition } from "react";
import { FilmCard, fmtRuntime, Poster } from "@/components/poster";
import { Lift } from "@/components/poster/lift";
import { cinemas, film as getFilm, filmLanguages, films } from "@/components/site/data";
import { ShowtimesMatrix } from "@/components/site/film/showtimes";
import { Spill } from "@/components/site/film/spill";
import { AlertForm } from "@/components/site/alert-form";
import { Icon } from "@/components/site/icons";
import { Page } from "@/components/site/page";
import { Rail } from "@/components/site/rail";
import { buildDays } from "@/components/site/schedule";
import { TrailerButton } from "@/components/site/trailer";
import { Skeleton } from "@/components/ui/skeleton";
import { type Film, getShowtimes } from "@/lib/catalog";
import { heroUrl, trailerEmbedUrl } from "@/lib/catalog/urls";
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
    <Page bleed>
      <Suspense fallback={<FilmSkeleton />}>
        <FilmBody params={params} />
      </Suspense>
    </Page>
  );
}

const btn =
  "flex h-[52px] items-center justify-center gap-2.5 rounded-full px-[26px] text-[16px] font-[620] whitespace-nowrap transition-[background-color,transform] duration-300 active:scale-[0.96] flex-1 md:flex-none";

async function FilmBody({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [f, t, all] = await Promise.all([getFilm(slug), getSiteMessages(locale), films()]);
  if (!f) notFound();
  const langs = await filmLanguages(f.id);
  const local = locale !== "en" ? f.titleLocal[locale] : undefined;
  const soon = f.status === "coming_soon";
  const trailer = trailerEmbedUrl(f.trailerUrl);
  const directors = f.crew.filter((c) => c.job === "Director").map((c) => c.name);
  const date = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const chips = [
    f.certificate,
    fmtRuntime(f.runtimeMin),
    tr(t.langs, f.originalLanguage),
    ...f.genres.slice(0, 2).map((g) => tr(t.genres, g)),
  ];
  const about: [string, string][] = [
    [
      soon ? t.film.releases : t.film.released,
      date.format(new Date(`${f.releaseDate}T12:00:00+05:30`)),
    ],
    [t.film.runtime, fmtRuntime(f.runtimeMin)],
    [
      t.film.languages,
      langs
        .map(
          (l) =>
            `${tr(t.langs, l.language)}${l.dubbed ? ` (${t.film.dubbed})` : ""}${l.subtitles ? `, ${fmt(t.film.subtitles, { lang: tr(t.langs, l.subtitles) })}` : ""}`,
        )
        .join(" · "),
    ],
    [t.film.certificate, f.certificate],
    [t.film.genre, f.genres.map((g) => tr(t.genres, g)).join(", ")],
    [t.film.formats, f.formats.map((x) => t.formatNames[x]).join(" · ")],
    ...(directors.length ? [[t.film.director, directors.join(", ")] as [string, string]] : []),
    ...(f.rating ? [[t.film.rating, `${f.rating}%`] as [string, string]] : []),
  ];
  const more = all.filter((x) => x.status === "now_showing" && x.id !== f.id);

  return (
    <>
      {f.backdropUrl && <Spill src={f.backdropUrl.replace("/w1280/", "/w300/")} />}
      <section className="relative isolate flex flex-col bg-[var(--spill)] md:block md:h-[max(560px,min(84svh,980px))] md:bg-transparent">
        <div className="relative h-[62svh] min-h-[380px] overflow-hidden md:absolute md:inset-0 md:h-auto">
          {f.backdropUrl && (
            <Image
              src={heroUrl(f)}
              alt=""
              fill
              priority
              sizes="100vw"
              className="settle object-cover object-[60%_30%] md:object-[50%_25%]"
            />
          )}
          <span
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(0deg,var(--spill)_0%,color-mix(in_oklab,var(--spill)_60%,transparent)_28%,transparent_60%),linear-gradient(180deg,rgb(10_10_9/0.5)_0%,transparent_22%)] md:bg-[linear-gradient(0deg,var(--spill)_0%,color-mix(in_oklab,var(--spill)_70%,transparent)_22%,transparent_55%),linear-gradient(90deg,rgb(10_10_9/0.75)_0%,rgb(10_10_9/0.2)_45%,rgb(10_10_9/0)_70%)]"
          />
        </div>
        <div className="gutter relative z-[2] -mt-[110px] flex flex-col md:absolute md:inset-x-0 md:bottom-[clamp(36px,5vw,72px)] md:mt-0 md:flex-row md:items-end md:gap-[clamp(24px,3vw,48px)]">
          <Lift className="hidden w-[clamp(170px,15vw,270px)] shrink-0 md:block">
            <ViewTransition name={`poster-${f.slug}`} share="morph" default="none">
              <Poster
                film={f}
                alt={`${f.title} poster`}
                className="rounded-[inherit]"
                sizes="270px"
                priority
              />
            </ViewTransition>
          </Lift>
          <div className="max-w-[640px] min-w-0">
            <h1 className="animate-rise mb-4 text-[clamp(38px,4.8vw,88px)] leading-[0.94] font-[800] tracking-[-0.04em] text-balance [overflow-wrap:anywhere] [font-stretch:125%]">
              {f.title}
            </h1>
            {local && (
              <p className="text-fg-2 animate-rise -mt-1.5 mb-4 text-[clamp(18px,1.6vw,24px)] font-[600]">
                {local}
              </p>
            )}
            <ul className="animate-rise mb-4 flex flex-wrap gap-2 [animation-delay:60ms]">
              {f.rating != null && (
                <li className="glass inline-flex h-[30px] items-center gap-[5px] rounded-full px-3 text-[13.5px] font-[580] tabular-nums">
                  <Icon name="star" className="text-amber size-3.5" />
                  {(f.rating / 10).toFixed(1)}
                </li>
              )}
              {chips.map((c) => (
                <li
                  key={c}
                  className="glass inline-flex h-[30px] items-center rounded-full px-3 text-[13.5px] font-[580]"
                >
                  {c}
                </li>
              ))}
            </ul>
            <p className="animate-rise mb-[26px] line-clamp-4 max-w-[56ch] text-[clamp(15.5px,1.05vw,17.5px)] text-[rgb(244_241_234/0.84)] [animation-delay:120ms]">
              {f.synopsis[locale]}
              {directors.length > 0 && (
                <b className="text-fg font-[600]">
                  {" "}
                  {fmt(t.film.directedBy, { name: directors.join(", ") })}
                </b>
              )}
            </p>
            <div className="animate-rise flex flex-wrap gap-3 [animation-delay:180ms]">
              <a href="#showtimes" className={`${btn} bg-fg text-[#0d0c0b] hover:bg-white`}>
                <Icon name={soon ? "bell" : "ticket"} />
                {soon ? t.home.remind : t.home.book}
              </a>
              {trailer && (
                <TrailerButton
                  embed={trailer}
                  label={`${f.title} · ${t.film.trailer}`}
                  close={t.film.trailerStop}
                  className={`${btn} glass hover:bg-fg/22`}
                >
                  <Icon name="play" />
                  {t.film.trailer}
                </TrailerButton>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="bg-[linear-gradient(180deg,var(--spill)_0,var(--color-bg)_900px)] pb-px">
        <section
          id="showtimes"
          aria-labelledby="showtimes-title"
          className="gutter scroll-mt-[60px] pt-[clamp(40px,4vw,64px)]"
        >
          {soon ? (
            <div className="bg-bg-1/70 rim max-w-2xl rounded-[22px] p-6 md:p-8">
              <h2 id="showtimes-title" className="h2">
                {t.film.showtimes}
              </h2>
              <p className="text-fg-2 mt-2">{t.film.comingSoonBody}</p>
              <AlertForm
                kind="bookings_open"
                filmId={f.id}
                consentText={fmt(t.more.alert.consentFilm, { film: f.title })}
                locale={locale}
                t={t.more.alert}
              />
            </div>
          ) : (
            <Suspense fallback={<MatrixSkeleton />}>
              <Showtimes film={f} locale={locale} t={t} />
            </Suspense>
          )}
        </section>

        {f.cast.length > 0 && (
          <Rail id="cast" title={t.film.cast} labels={t.home} itemWidth="clamp(104px,8.6vw,150px)">
            {f.cast.map((c) => (
              <li key={c.name + c.role}>
                <figure className="group">
                  <span
                    aria-hidden
                    className="bg-bg-2 rim text-fg-2 grid aspect-square w-full place-items-center rounded-full text-[clamp(22px,2vw,32px)] font-[700] [font-stretch:112%] transition-transform duration-600 ease-[var(--ease-out)] group-hover:scale-105"
                  >
                    {c.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join("")}
                  </span>
                  <figcaption className="mt-3 text-center text-[14.5px] leading-[1.3] font-[600]">
                    {c.name}
                    <span className="text-fg-3 mt-0.5 line-clamp-2 block text-[13px] font-[450]">
                      {c.role}
                    </span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </Rail>
        )}

        <section aria-labelledby="about-title" className="gutter pt-[clamp(40px,5vw,72px)]">
          <h2 id="about-title" className="h2 mb-[clamp(14px,1.4vw,22px)]">
            {t.film.about}
          </h2>
          <dl className="grid grid-cols-2 gap-6 md:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
            {about.map(([k, v]) => (
              <div key={k}>
                <dt className="text-fg-3 mb-1 text-[13.5px]">{k}</dt>
                <dd className="text-[16px] font-[560]">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {more.length > 0 && (
          <Rail id="more" title={t.film.more} labels={t.home} itemWidth="clamp(142px,15.2vw,268px)">
            {more.map((x) => (
              <li key={x.id}>
                <FilmCard film={x} locale={locale} t={t} morph />
              </li>
            ))}
          </Rail>
        )}
      </div>
    </>
  );
}

function FilmSkeleton() {
  return (
    <div aria-busy="true">
      <div className="bg-bg-1 h-[62svh] min-h-[380px] md:h-[max(560px,min(84svh,980px))]" />
      <div className="gutter pt-12">
        <MatrixSkeleton />
      </div>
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
      title: c.name,
      name: c.city.name[locale],
      citySlug: c.city.slug,
      sub: tr(t.langs, s.language),
    };
  });
  return (
    <ShowtimesMatrix
      days={days}
      t={t}
      locale={locale}
      updated={istTime12(new Date())}
      title={
        <h2 id="showtimes-title" className="h2">
          {t.film.showtimes}
        </h2>
      }
    />
  );
}

function MatrixSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <div className="mt-6 flex gap-2.5 overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-[82px] w-[72px] shrink-0 rounded-[18px]" />
        ))}
      </div>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="mt-7 grid gap-4 md:grid-cols-[320px_1fr]">
          <Skeleton className="h-6 w-48" />
          <div className="flex flex-wrap gap-2.5">
            {Array.from({ length: 4 }, (_, j) => (
              <Skeleton key={j} className="h-[70px] w-[124px] rounded-[14px]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
