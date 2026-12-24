import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { FilmCard, fmtRuntime } from "@/components/poster";
import { CinemaCard } from "@/components/site/cinema-card";
import { cinemas, films, offers } from "@/components/site/data";
import { Hero, type NextShows } from "@/components/site/home/hero";
import { RemindButton } from "@/components/site/home/remind";
import { StartingSoon, type SoonShow } from "@/components/site/home/starting-soon";
import { Page } from "@/components/site/page";
import { hallFromLayout } from "@/components/world/hall";
import { Rail } from "@/components/site/rail";
import { getShowtimes, type Showtime } from "@/lib/catalog";
import { backdropUrl, heroUrl, trailerEmbedUrl } from "@/lib/catalog/urls";
import { dayMonth, inr, time12 } from "@/lib/catalog/format";
import { isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import type { OfferBenefit } from "@/lib/types";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

const shortName = (name: string) => name.replace(/^Max Cinema /, "");

async function upcoming() {
  await connection();
  return getShowtimes({ date: istDateKey(), days: 2 });
}

const big = (b: OfferBenefit) =>
  b.type === "percent"
    ? `${b.percent}%`
    : b.type === "bogo"
      ? "1+1"
      : inr(b.type === "flat" ? b.amountPaise : b.pricePaise);

const OFFER_TONES = ["var(--color-amber)", "var(--color-sage)", "var(--color-coral)", "#e8dcc8"];

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, all, cins, offerList] = await Promise.all([
    getSiteMessages(locale),
    films(),
    cinemas(),
    offers(),
  ]);
  const now = all.filter((f) => f.status === "now_showing");
  const soon = all.filter((f) => f.status === "coming_soon");
  const featured = now
    .filter((f) => f.backdropUrl)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 5);
  const shows = upcoming();
  const hall = cins
    .flatMap((c) => c.screens)
    .filter((s) => s.capacity <= 300)
    .sort((a, b) => b.capacity - a.capacity)[0];
  const cinemaName = new Map(cins.map((c) => [c.id, shortName(c.name)]));
  const next: Promise<NextShows> = shows.then((list) => {
    const today = istDateKey();
    const out: NextShows = {};
    for (const f of featured) {
      const s = list.find((x) => x.filmId === f.id && !x.soldOut);
      if (s)
        out[f.slug] = {
          time: time12(s.startsAt),
          cinema: cinemaName.get(s.cinemaId) ?? "",
          tomorrow: s.dateKey !== today,
        };
    }
    return out;
  });

  return (
    <Page bleed>
      <h1 className="sr-only">Max Cinema</h1>
      <Hero
        hall={hall ? hallFromLayout(hall.id, hall.layout, 0.58) : null}
        locale={locale}
        t={t.home}
        trailerClose={t.film.trailerStop}
        next={next}
        films={featured.map((f) => ({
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
          synopsis: f.synopsis[locale],
          trailer: trailerEmbedUrl(f.trailerUrl),
        }))}
      />

      <div className="bg-bg relative">
        <Rail
          id="now"
          className="pt-2!"
          title={t.home.nowTitle}
          more={{ href: `/${locale}/movies`, label: t.home.allFilms }}
          labels={t.home}
          itemWidth="clamp(142px,15.2vw,268px)"
        >
          {now.map((f, i) => (
            <li key={f.id}>
              <FilmCard film={f} locale={locale} t={t} morph priority={i < 2} />
            </li>
          ))}
        </Rail>

        <Suspense fallback={<RailSkeleton />}>
          <Starting shows={shows} locale={locale} t={t} />
        </Suspense>

        {soon.length > 0 && (
          <Rail
            id="soon"
            title={t.home.soonTitle}
            labels={t.home}
            more={{ href: `/${locale}/calendar`, label: t.more.home.calendar }}
            itemWidth="clamp(280px,40vw,720px)"
          >
            {soon.map((f) => (
              <li key={f.id} className="lift bg-bg-2 aspect-[16/8.2] overflow-hidden">
                <Image
                  src={backdropUrl(f)}
                  alt=""
                  fill
                  sizes="(min-width: 768px) 40vw, 85vw"
                  className="object-cover"
                />
                <span
                  aria-hidden
                  className="absolute inset-0 bg-[linear-gradient(0deg,rgb(8_8_7/0.9)_0%,rgb(8_8_7/0)_58%)]"
                />
                <div className="absolute inset-x-[clamp(16px,1.8vw,28px)] bottom-[clamp(14px,1.6vw,24px)] flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="mb-1 text-[clamp(19px,2vw,34px)] leading-[1.02] font-[760] tracking-[-0.03em] [font-stretch:118%]">
                      <Link
                        href={`/${locale}/movies/${f.slug}`}
                        className="rounded-[14px] after:absolute after:inset-0 after:content-['']"
                      >
                        {f.title}
                      </Link>
                    </h3>
                    <p className="text-fg-2 text-[14.5px]">
                      {dayMonth(f.releaseDate, locale)} · {tr(t.langs, f.originalLanguage)}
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
                </div>
              </li>
            ))}
          </Rail>
        )}

        <section id="cinemas" aria-labelledby="cinemas-title" className="pt-[clamp(40px,5vw,72px)]">
          <div className="gutter mb-[clamp(14px,1.4vw,22px)] flex items-end justify-between gap-4">
            <div>
              <h2 id="cinemas-title" className="h2">
                {t.home.cinemasTitle}
              </h2>
              <p className="text-fg-2 mt-1.5 text-[15px]">{t.home.cinemasLead}</p>
            </div>
            <Link
              href={`/${locale}/cinemas`}
              className="text-fg-2 hover:text-fg text-[15px] font-[560] whitespace-nowrap transition-colors"
            >
              {t.home.allCinemas}
            </Link>
          </div>
          <ul className="gutter no-scrollbar grid auto-cols-[82%] grid-flow-col gap-[clamp(12px,1.2vw,22px)] overflow-x-auto pb-1.5 max-[600px]:snap-x max-[600px]:snap-mandatory max-[600px]:scroll-px-[var(--gutter)] min-[601px]:grid-flow-row min-[601px]:grid-cols-2 xl:grid-cols-4 [&>li]:snap-start">
            {cins.map((c) => {
              const main = [...c.screens].sort((a, b) => b.capacity - a.capacity)[0];
              return (
                <li key={c.id} className="flex">
                  <CinemaCard
                    href={`/${locale}/cinemas/${c.slug}`}
                    near={t.home.nearest}
                    className="w-full"
                    c={{
                      slug: c.slug,
                      name: shortName(c.name),
                      area: c.city.name[locale],
                      citySlug: c.city.slug,
                      features: c.amenities.map((a) => tr(t.data, a)).join(" · "),
                      layout: main?.layout ?? null,
                      foot: t.home.seeShowtimes,
                      meta: `${c.screens.length} · ${c.shortCode}`,
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </section>

        {offerList.length > 0 && (
          <Rail
            id="offers"
            title={t.home.offersTitle}
            more={{ href: `/${locale}/offers`, label: t.home.offersAll }}
            labels={t.home}
            itemWidth="clamp(260px,28vw,440px)"
          >
            {offerList.map((o, i) => (
              <li key={o.id} className="flex">
                <Link
                  href={`/${locale}/offers#${o.code}`}
                  style={{ "--c": OFFER_TONES[i % OFFER_TONES.length] } as React.CSSProperties}
                  className="flex min-h-[clamp(220px,17vw,290px)] w-full flex-col rounded-[22px] bg-[color-mix(in_oklab,var(--c)_13%,var(--color-bg-1))] p-[clamp(20px,1.8vw,30px)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c)_18%,transparent)] transition-transform duration-600 ease-[var(--ease-out)] hover:-translate-y-[3px] active:scale-[0.985]"
                >
                  <span className="text-[clamp(48px,4.6vw,80px)] leading-[0.9] font-[800] tracking-[-0.05em] text-[var(--c)] [font-stretch:125%]">
                    {big(o.benefit)}
                  </span>
                  <span className="mt-auto block pt-7 text-[18px] font-[650]">
                    {o.title[locale]}
                  </span>
                  <span className="text-fg-2 mt-1 line-clamp-2 text-[14.5px]">
                    {o.description[locale]}
                  </span>
                  <code className="mt-3.5 self-start rounded-[8px] border border-dashed border-[color-mix(in_oklab,var(--c)_50%,transparent)] px-2.5 py-[5px] font-sans text-[13.5px] font-[600] tracking-[0.04em]">
                    {o.code}
                  </code>
                </Link>
              </li>
            ))}
          </Rail>
        )}
      </div>
    </Page>
  );
}

async function Starting({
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
  const cin = new Map(cins.map((c) => [c.id, c]));
  const today = istDateKey();
  const seen = new Set<string>();
  const out: SoonShow[] = [];
  for (const s of list) {
    const f = film.get(s.filmId);
    const c = cin.get(s.cinemaId);
    const k = `${s.filmId}|${c?.city.slug}`;
    if (!f || !c || s.soldOut || seen.has(k)) continue;
    seen.add(k);
    out.push({
      id: s.id,
      filmId: f.id,
      title: f.title,
      backdrop: f.backdropUrl?.replace("/w1280/", "/w780/") ?? null,
      startsAt: s.startsAt.getTime(),
      time: time12(s.startsAt),
      tomorrow: s.dateKey !== today,
      cinema: shortName(c.name),
      citySlug: c.city.slug,
      screen: s.screenName,
      occupancy: s.occupancy,
      fastFilling: s.fastFilling,
    });
  }
  return (
    <StartingSoon
      shows={out}
      locale={locale}
      t={t.home}
      cities={Object.fromEntries(cins.map((c) => [c.city.slug, c.city.name[locale]]))}
    />
  );
}

function RailSkeleton() {
  return (
    <div aria-hidden className="pt-[clamp(40px,5vw,72px)]">
      <div className="gutter mb-[clamp(14px,1.4vw,22px)]">
        <div className="bg-bg-2 h-7 w-56 rounded-[8px]" />
        <div className="bg-bg-1 mt-2 h-4 w-72 max-w-full rounded-[6px]" />
      </div>
      <div className="gutter flex gap-[clamp(12px,1.2vw,22px)] overflow-hidden pt-1.5 pb-5">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="bg-bg-1 aspect-[16/10] w-[clamp(268px,27vw,470px)] shrink-0 rounded-[14px]"
          />
        ))}
      </div>
    </div>
  );
}
