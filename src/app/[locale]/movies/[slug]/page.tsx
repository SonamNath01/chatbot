import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { FilmCard, fmtRuntime, Poster } from "@/components/poster";
import { AlertForm } from "@/components/site/alert-form";
import { cinemas, film as getFilm, filmLanguages, films } from "@/components/site/data";
import { filmFlags, liveTags, reviewSummary } from "@/components/site/extras";
import { FilmStage, HallNote } from "@/components/site/film/film-stage";
import { ShowBoard } from "@/components/site/film/showtimes";
import { tagLabel } from "@/components/site/films/tags";
import { Icon } from "@/components/site/icons";
import { Page } from "@/components/site/page";
import { Rail } from "@/components/site/rail";
import { buildDays } from "@/components/site/schedule";
import { Stars } from "@/components/site/stars";
import { TrailerButton } from "@/components/site/trailer";
import { Skeleton } from "@/components/ui/skeleton";
import { hallFromLayout } from "@/components/world/hall";
import { type Film, getShowtimes } from "@/lib/catalog";
import { dayMonth, dayMonthYear, time12 } from "@/lib/catalog/format";
import { heroUrl, trailerEmbedUrl } from "@/lib/catalog/urls";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";
import { hallCopy } from "@/messages/site/hall";

export async function generateStaticParams() {
  const slugs = (await films()).map((f) => ({ slug: f.slug }));
  // Cache Components rejects an empty list, so an unseeded database builds one 404 page instead.
  return slugs.length ? slugs : [{ slug: "_" }];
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
      <Suspense fallback={<div aria-busy="true" className="h-[max(620px,100svh)]" />}>
        <FilmBody params={params} />
      </Suspense>
    </Page>
  );
}

const btn =
  "flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full px-[26px] text-[16px] font-[640] whitespace-nowrap transition-[background-color,transform] duration-300 active:scale-[0.96] sm:flex-none";
const section = "gutter pt-[clamp(72px,9vw,140px)]";

async function FilmBody({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [f, t, all] = await Promise.all([getFilm(slug), getSiteMessages(locale), films()]);
  if (!f) notFound();
  const [langs, flags] = await Promise.all([filmLanguages(f.id), filmFlags()]);
  const copy = hallCopy(locale);
  const flag = flags[f.id];
  const summary = flag?.summary?.[locale];
  const local = locale !== "en" ? f.titleLocal[locale] : undefined;
  const soon = f.status === "coming_soon";
  const trailer = trailerEmbedUrl(f.trailerUrl);
  const directors = f.crew.filter((c) => c.job === "Director").map((c) => c.name);
  const facts: [string, string][] = [
    [soon ? t.film.releases : t.film.released, dayMonthYear(f.releaseDate, locale)],
    [t.film.runtime, fmtRuntime(f.runtimeMin)],
    [t.film.certificate, f.certificate],
    [
      t.film.languages,
      langs
        .map(
          (l) =>
            `${tr(t.langs, l.language)}${l.dubbed ? ` (${t.film.dubbed})` : ""}${l.subtitles ? `, ${fmt(t.film.subtitles, { lang: tr(t.langs, l.subtitles) })}` : ""}`,
        )
        .join(" · "),
    ],
    [t.film.genre, f.genres.map((g) => tr(t.genres, g)).join(", ")],
    [t.film.formats, f.formats.map((x) => t.formatNames[x]).join(" · ")],
    ...(f.rating ? [[t.film.rating, `${f.rating}%`] as [string, string]] : []),
    ...(flag?.audioDescription ? [[t.films.access, t.more.films.audio] as [string, string]] : []),
  ];
  const credits: [string, string, boolean][] = [
    ...directors.map((n) => [t.film.director, n, true] as [string, string, boolean]),
    ...f.cast.map((c) => [c.role, c.name, true] as [string, string, boolean]),
    ...f.crew
      .filter((c) => copy.jobs[c.job])
      .map((c) => [copy.jobs[c.job], c.name, false] as [string, string, boolean]),
  ];
  const more = all.filter((x) => x.status === "now_showing" && x.id !== f.id);

  return (
    <>
      <FilmStage
        film={heroUrl(f)}
        board={
          <section
            id="showtimes"
            aria-labelledby="showtimes-title"
            className="gutter relative scroll-mt-0 bg-[linear-gradient(180deg,transparent,rgb(10_10_9/0.88)_130px,var(--color-bg)_560px)] pt-[clamp(96px,11vw,150px)] pb-4"
          >
            {soon ? (
              <div className="grid gap-x-16 gap-y-4 lg:grid-cols-2">
                <div>
                  <h2 id="showtimes-title" className="font-display text-display-m">
                    {fmt(t.more.calendar.opens, { date: dayMonth(f.releaseDate, locale) })}
                  </h2>
                  <p className="text-fg-2 mt-3 max-w-[44ch] text-[17px]">{t.film.comingSoonBody}</p>
                </div>
                <AlertForm
                  kind="bookings_open"
                  filmId={f.id}
                  consentText={fmt(t.more.alert.consentFilm, { film: f.title })}
                  locale={locale}
                  t={t.more.alert}
                />
              </div>
            ) : (
              <Suspense fallback={<BoardSkeleton />}>
                <Showtimes film={f} locale={locale} t={t} />
              </Suspense>
            )}
          </section>
        }
      >
        <div data-ask-clear className="gutter">
          <h1
            className={`unsqueeze font-[820] text-balance [overflow-wrap:anywhere] [font-stretch:125%] ${
              f.title.length > 26
                ? "text-[clamp(32px,4.4vw,88px)] leading-[0.96] tracking-[-0.035em]"
                : "text-[clamp(44px,7.2vw,146px)] leading-[0.88] tracking-[-0.045em]"
            }`}
          >
            {f.title}
          </h1>
          <div className="mt-4 grid items-end gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
            <div className="min-w-0">
              <p className="text-fg-2 animate-rise text-[15px] font-[540] [animation-delay:160ms] md:text-[16px]">
                {local && <span className="text-fg me-3">{local}</span>}
                {f.rating != null && (
                  <span className="text-fg me-3 tabular-nums">
                    <Icon
                      name="star"
                      className="text-amber me-1.5 inline size-[15px] align-[-1.5px]"
                    />
                    {(f.rating / 10).toFixed(1)}
                  </span>
                )}
                <span>
                  {[
                    f.certificate,
                    fmtRuntime(f.runtimeMin),
                    tr(t.langs, f.originalLanguage),
                    f.genres
                      .slice(0, 2)
                      .map((g) => tr(t.genres, g))
                      .join(", "),
                  ].join(" · ")}
                </span>
                {!soon && (
                  <Suspense>
                    <Tags filmId={f.id} locale={locale} t={t} />
                  </Suspense>
                )}
              </p>
              <div className="animate-rise mt-6 flex flex-wrap gap-3 [animation-delay:240ms]">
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
            <div className="animate-rise [animation-delay:320ms]">
              <p className="line-clamp-3 text-[16px] leading-normal text-[rgb(244_241_234/0.86)] max-lg:max-w-[56ch] lg:line-clamp-5">
                {summary ?? f.synopsis[locale]}
              </p>
              <Suspense fallback={<HallNote hall={null} />}>
                <NextHall film={f} locale={locale} />
              </Suspense>
            </div>
          </div>
        </div>
      </FilmStage>

      <div className="bg-bg relative">
        <section
          aria-labelledby="about-title"
          className={`${section} grid gap-x-[clamp(32px,6vw,112px)] gap-y-10 lg:grid-cols-[clamp(220px,22vw,380px)_1fr]`}
        >
          <Poster
            film={f}
            alt={`${f.title} poster`}
            sizes="(min-width: 1024px) 24vw, 60vw"
            className="w-[min(60vw,300px)] self-start rounded-[5px] lg:w-full"
          />
          <div className="min-w-0">
            <h2 id="about-title" className="sr-only">
              {t.film.about}
            </h2>
            <p className="max-w-[46ch] text-[clamp(19px,1.9vw,30px)] leading-[1.38] font-[480] text-pretty">
              {f.synopsis[locale]}
            </p>
            <dl className="mt-[clamp(32px,4vw,56px)] grid max-w-[880px] sm:grid-cols-2 sm:gap-x-12">
              {facts.map(([k, v]) => (
                <div
                  key={k}
                  className="grid grid-cols-[minmax(108px,36%)_1fr] items-baseline gap-4 border-t border-[var(--color-line)] py-3"
                >
                  <dt className="text-fg-3 text-[14px]">{k}</dt>
                  <dd className="text-[15.5px] font-[560]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {credits.length > 0 && (
          <section id="cast" aria-labelledby="cast-title" className={section}>
            <h2 id="cast-title" className="h2 mb-[clamp(24px,3vw,44px)] text-center">
              {copy.credits}
            </h2>
            <dl className="mx-auto grid max-w-[1000px] gap-y-[clamp(6px,0.7vw,12px)]">
              {credits.map(([role, name, link], i) => (
                <div
                  key={name + role + i}
                  className="grid grid-cols-2 items-baseline gap-x-[clamp(14px,2vw,32px)]"
                >
                  <dt className="text-fg-3 text-end text-[clamp(13.5px,1.15vw,18px)] leading-tight text-balance">
                    {role}
                  </dt>
                  <dd className="text-[clamp(17px,1.75vw,28px)] leading-tight font-[660] [font-stretch:108%]">
                    {link ? (
                      <Link
                        href={`/${locale}/movies?q=${encodeURIComponent(name)}`}
                        className="hover:text-amber inline-block py-1.5 transition-colors"
                      >
                        {name}
                      </Link>
                    ) : (
                      <span className="inline-block py-1.5">{name}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {!soon && (
          <Suspense fallback={<Skeleton className="gutter mt-16 h-40" />}>
            <Reviews filmId={f.id} locale={locale} t={t} />
          </Suspense>
        )}

        {more.length > 0 && (
          <Rail
            id="more"
            title={t.film.more}
            labels={t.home}
            itemWidth="clamp(132px,12vw,210px)"
            className="pt-[clamp(72px,9vw,140px)]!"
          >
            {more.map((x) => (
              <li key={x.id}>
                <FilmCard film={x} locale={locale} t={t} />
              </li>
            ))}
          </Rail>
        )}
      </div>
    </>
  );
}

/** The hall on screen is a real one: where this film plays next, as full as that show is now. */
async function NextHall({ film, locale }: { film: Film; locale: Locale }) {
  await connection();
  const [shows, cins] = await Promise.all([
    getShowtimes({ filmId: film.id, date: istDateKey(), days: 7 }),
    cinemas(),
  ]);
  const s = shows.find((x) => !x.soldOut);
  const c = cins.find((x) => x.id === s?.cinemaId);
  const screen =
    c?.screens.find((x) => x.id === s?.screenId) ??
    cins.flatMap((x) => x.screens).sort((a, b) => b.capacity - a.capacity)[0];
  if (!screen) return null;
  return (
    <HallNote hall={hallFromLayout(screen.id, screen.layout, s ? s.occupancy : 0.5)}>
      {s &&
        c &&
        fmt(hallCopy(locale).inHall, {
          hall: s.screenName,
          cinema: c.name.replace(/^Max Cinema /, ""),
          time: time12(s.startsAt),
          n: s.capacity - s.taken,
        })}
    </HallNote>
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
      title: c.name.replace(/^Max Cinema /, ""),
      sub: c.city.name[locale],
      citySlug: c.city.slug,
    };
  });
  return (
    <ShowBoard
      days={days}
      t={t}
      locale={locale}
      updated={time12(new Date())}
      title={
        <h2 id="showtimes-title" className="font-display text-display-m">
          {t.film.showtimes}
        </h2>
      }
    />
  );
}

function BoardSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="h-10 w-56" />
      <div className="mt-20 grid gap-6">
        {[62, 38, 74].map((w, i) => (
          <Skeleton
            key={w}
            className="h-[88px] rounded-[5px]"
            style={{ width: `${w}%`, marginInlineStart: `${i * 12}%` }}
          />
        ))}
      </div>
    </div>
  );
}

async function Tags({ filmId, locale, t }: { filmId: string; locale: Locale; t: SiteMessages }) {
  await connection();
  const [tags, cins] = await Promise.all([liveTags(), cinemas()]);
  const cities = Object.fromEntries(cins.map((c) => [c.city.slug, c.city.name[locale]]));
  const list = (tags[filmId] ?? []).map((tag) => tagLabel(tag, t.more.films, cities));
  return list.length > 0 && <span className="text-amber block">{list.join(" · ")}</span>;
}

async function Reviews({ filmId, locale, t }: { filmId: string; locale: Locale; t: SiteMessages }) {
  await connection();
  const r = await reviewSummary(filmId);
  const m = t.more.reviews;
  return (
    <section aria-labelledby="reviews-title" className={section}>
      <div className="grid gap-x-[clamp(32px,6vw,112px)] gap-y-8 lg:grid-cols-[clamp(220px,22vw,380px)_1fr]">
        <div>
          <h2 id="reviews-title" className="h2">
            {m.title}
          </h2>
          {r.avg != null && (
            <p className="text-fg-2 mt-3 text-[15px]">
              <Stars value={r.avg} className="mb-1.5 flex" />
              {fmt(r.count === 1 ? m.one : m.summary, { avg: r.avg.toFixed(1), n: r.count })}
            </p>
          )}
        </div>
        {r.list.length === 0 ? (
          <p className="text-fg-2 max-w-[52ch] text-[17px]">{m.empty}</p>
        ) : (
          <ul>
            {r.list.map((x) => (
              <li
                key={x.id}
                className="border-t border-[var(--color-line)] py-6 first:border-0 first:pt-0"
              >
                {x.body && (
                  <blockquote className="max-w-[60ch] text-[clamp(17px,1.4vw,21px)] leading-[1.45]">
                    {x.body}
                  </blockquote>
                )}
                <p className="text-fg-2 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
                  <Stars value={x.rating} />
                  {x.name || m.anon} · {dayMonth(x.createdAt, locale)}
                  <span className="text-sage inline-flex items-center gap-1.5 font-[600]">
                    <Icon name="check" className="size-3.5" />
                    {m.verified}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
