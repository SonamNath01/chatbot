import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { fmtRuntime } from "@/components/poster";
import { cinemas, comingSoon, films, offers } from "@/components/site/data";
import { AnySeat } from "@/components/site/home/any-seat";
import { homeCopy } from "@/components/site/home/copy";
import { Hero, type NextShows } from "@/components/site/home/hero";
import { OneTake } from "@/components/site/home/one-take";
import { OfferStubs } from "@/components/site/home/offer-stubs";
import { PosterWall } from "@/components/site/home/poster-wall";
import { Programme, type ProgrammeCinema } from "@/components/site/home/programme";
import { RemindButton } from "@/components/site/home/remind";
import { Page } from "@/components/site/page";
import { hallFromLayout } from "@/components/world/hall";
import { getShowtimes, type Showtime } from "@/lib/catalog";
import { inr, time12 } from "@/lib/catalog/format";
import { backdropUrl, heroUrl, trailerEmbedUrl } from "@/lib/catalog/urls";
import { isLocale, type Locale } from "@/lib/i18n";
import { addDaysKey, istDateKey } from "@/lib/time";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

const shortName = (name: string) => name.replace(/^Max Cinema /, "");
const DATE_LOCALE = { en: "en-IN", gu: "gu-IN", hi: "hi-IN" } as const;

async function upcoming() {
  await connection();
  return getShowtimes({ date: istDateKey(), days: 2 });
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, all, soon, cins, offerList] = await Promise.all([
    getSiteMessages(locale),
    films(),
    comingSoon(),
    cinemas(),
    offers(),
  ]);
  const copy = homeCopy(locale);
  const now = all.filter((f) => f.status === "now_showing");
  const [featured, others] = ((list) => [list.slice(0, 6), list.slice(6, 8)])(
    now.filter((f) => f.backdropUrl).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)),
  );
  const halls = cins.map((c) => {
    const s = [...c.screens].sort((a, b) => b.capacity - a.capacity)[0];
    return {
      id: s.id,
      cinema: shortName(c.name),
      slug: c.slug,
      name: s.name,
      capacity: s.capacity,
      layout: s.layout,
    };
  });
  const main = halls.filter((h) => h.capacity <= 300).sort((a, b) => b.capacity - a.capacity)[0];
  const shows = upcoming();
  const cinemaName = new Map(cins.map((c) => [c.id, shortName(c.name)]));
  const next: Promise<NextShows> = shows.then((list) => {
    const today = istDateKey();
    const out: NextShows = {};
    for (const f of [...featured, ...others]) {
      const s = list.find((x) => x.filmId === f.id && !x.soldOut);
      if (s)
        out[f.slug] = {
          at: new Date(s.startsAt).getTime(),
          time: time12(s.startsAt),
          cinema: cinemaName.get(s.cinemaId) ?? "",
          tomorrow: s.dateKey !== today,
        };
    }
    return out;
  });
  const date = (d: string | Date, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(DATE_LOCALE[locale], { ...opts, timeZone: "Asia/Kolkata" }).format(
      new Date(d),
    );

  const card = (f: (typeof now)[number]) => ({
    slug: f.slug,
    title: f.title,
    local: locale !== "en" ? f.titleLocal[locale] : undefined,
    backdrop: heroUrl(f),
    thumb: f.backdropUrl!.replace("/w1280/", "/w300/"),
    rating: f.rating ? (f.rating / 10).toFixed(1) : null,
    meta: [
      f.certificate,
      fmtRuntime(f.runtimeMin),
      f.genres
        .slice(0, 2)
        .map((g) => tr(t.genres, g))
        .join(", "),
      tr(t.langs, f.originalLanguage),
    ].join(" · "),
    trailer: trailerEmbedUrl(f.trailerUrl),
  });
  const tonight = [...featured.slice(1), ...others].map(card);
  const reel = tonight.map((f) => f.backdrop);

  return (
    <Page bleed>
      <h1 className="sr-only">Max Cinema</h1>
      <Hero
        hall={main ? hallFromLayout(main.id, main.layout, 0.66) : null}
        locale={locale}
        t={t.home}
        trailerClose={t.film.trailerStop}
        next={next}
        startsIn={copy.startsIn}
        films={featured.map(card)}
        reel={reel}
      />

      <OneTake
        films={tonight}
        reel={reel}
        next={next}
        title={t.home.nowTitle}
        all={{ href: `/${locale}/movies`, label: t.home.allFilms }}
        locale={locale}
        startsIn={copy.startsIn}
        t={t.home}
      >
        <div className="bg-bg relative">
          <PosterWall
            title={t.home.nowTitle}
            more={{ href: `/${locale}/movies`, label: t.home.allFilms }}
            films={now}
            locale={locale}
            t={t}
          />
        </div>
      </OneTake>

      <div className="bg-bg relative pb-[clamp(72px,9vw,140px)]">
        <Suspense fallback={<div className="h-[760px]" />}>
          <Tonight shows={shows} locale={locale} t={t} />
        </Suspense>
      </div>

      <AnySeat
        halls={halls}
        film={heroUrl(featured[3] ?? featured[0])}
        locale={locale}
        copy={copy}
      />

      <div className="bg-bg relative">
        {soon.length > 0 && (
          <section aria-labelledby="soon-title" className="gutter pt-[clamp(72px,9vw,140px)]">
            <div className="flex items-end justify-between gap-6">
              <h2 id="soon-title" className="font-display text-display-m">
                {t.home.soonTitle}
              </h2>
              <Link
                href={`/${locale}/calendar`}
                className="text-fg-2 hover:text-fg flex h-11 items-center text-[15px] font-[560] transition-colors"
              >
                {t.more.home.calendar}
              </Link>
            </div>
            <ul className="mt-8">
              {soon.map((f) => (
                <li
                  key={f.id}
                  className="soon group relative isolate grid grid-cols-[62px_minmax(0,1fr)_auto] items-center gap-x-4 py-4 shadow-[0_-1px_0_var(--color-line)] md:grid-cols-[150px_minmax(0,1fr)_auto] md:gap-x-8 md:py-5"
                >
                  <p className="text-fg-2 text-[14px] leading-tight md:text-[15px]">
                    <b className="text-fg block text-[30px] leading-none font-[760] [font-stretch:112%] tabular-nums md:text-[46px]">
                      {date(f.releaseDate, { day: "numeric" })}
                    </b>
                    {date(f.releaseDate, { month: "short", year: "numeric" })}
                  </p>
                  <div className="min-w-0">
                    <h3 className="text-[clamp(20px,3.1vw,50px)] leading-[1.02] font-[760] tracking-[-0.03em] text-balance [font-stretch:118%]">
                      <Link
                        href={`/${locale}/movies/${f.slug}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {f.title}
                      </Link>
                    </h3>
                    <p className="text-fg-2 mt-1.5 text-[14.5px]">
                      {tr(t.langs, f.originalLanguage)}
                      {f.genres.length > 0 &&
                        ` · ${f.genres
                          .slice(0, 2)
                          .map((g) => tr(t.genres, g))
                          .join(", ")}`}
                    </p>
                  </div>
                  <RemindButton
                    filmId={f.id}
                    title={f.title}
                    t={t.home}
                    alert={t.more.alert}
                    locale={locale}
                    className="relative z-10"
                  />
                  <span aria-hidden className="soon-still screen-edge">
                    <Image
                      src={backdropUrl(f)}
                      alt=""
                      fill
                      sizes="520px"
                      className="object-cover"
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {offerList.length > 0 && (
          <OfferStubs
            title={t.home.offersTitle}
            lead={copy.offersLead}
            more={{ href: `/${locale}/offers`, label: t.home.offersAll }}
            offers={offerList}
            locale={locale}
          />
        )}
      </div>
    </Page>
  );
}

async function Tonight({
  shows,
  locale,
  t,
}: {
  shows: Promise<Showtime[]>;
  locale: Locale;
  t: SiteMessages;
}) {
  const [list, all, cins] = await Promise.all([shows, films(), cinemas()]);
  const film = new Map(all.map((f) => [f.id, f]));
  const todayKey = istDateKey();
  const left = list.filter((s) => s.dateKey === todayKey);
  const today = left.length >= cins.length;
  const key = today ? todayKey : addDaysKey(todayKey, 1);
  const programme: ProgrammeCinema[] = cins
    .map((c) => ({
      slug: c.slug,
      citySlug: c.city.slug,
      name: shortName(c.name),
      screens: [...c.screens]
        .sort((a, b) => b.capacity - a.capacity)
        .map((s) => ({
          id: s.id,
          name: s.name,
          shows: list
            .filter((x) => x.screenId === s.id && x.dateKey === key)
            .flatMap((x) => {
              const f = film.get(x.filmId);
              if (!f) return [];
              return {
                id: x.id,
                title: f.title,
                still: f.backdropUrl?.replace("/w1280/", "/w780/") ?? null,
                start: x.startsAt.getTime(),
                end: x.startsAt.getTime() + f.runtimeMin * 60_000,
                time: time12(x.startsAt),
                meta: tr(t.langs, x.language),
                price: inr(x.minPricePaise),
                taken: x.occupancy,
                soldOut: x.soldOut,
              };
            }),
        }))
        .filter((s) => s.shows.length),
    }))
    .filter((c) => c.screens.length);
  return <Programme cinemas={programme} locale={locale} today={today} copy={homeCopy(locale)} />;
}
