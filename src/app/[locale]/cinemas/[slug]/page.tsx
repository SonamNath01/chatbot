import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CinemaHalls } from "@/components/site/cinema-halls";
import { cinema as getCinema, cinemas, directionsUrl, films } from "@/components/site/data";
import { FamilyList } from "@/components/site/family-list";
import { ShowBoard } from "@/components/site/film/showtimes";
import { Icon } from "@/components/site/icons";
import { Page } from "@/components/site/page";
import { buildDays } from "@/components/site/schedule";
import { Skeleton } from "@/components/ui/skeleton";
import { type Cinema, getShowtimes } from "@/lib/catalog";
import { clock12, time12 } from "@/lib/catalog/format";
import { mapsDirections, olaLink, uberLink } from "@/lib/catalog/geo";
import { FAMILY, NO_FAMILY } from "@/lib/catalog/site-rules";
import { heroUrl } from "@/lib/catalog/urls";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";
import { hallCopy } from "@/messages/site/hall";

export async function generateStaticParams() {
  const slugs = (await cinemas()).map((c) => ({ slug: c.slug }));
  // Cache Components rejects an empty list, so an unseeded database builds one 404 page instead.
  return slugs.length ? slugs : [{ slug: "_" }];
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
    <Page bleed>
      <Suspense fallback={<div aria-busy="true" className="h-[max(680px,100svh)]" />}>
        <CinemaBody params={params} />
      </Suspense>
    </Page>
  );
}

const btn =
  "flex h-12 items-center justify-center gap-2.5 rounded-full px-4 text-[15px] md:px-6 md:text-[15.5px] font-[640] whitespace-nowrap transition-[background-color,transform] duration-300 active:scale-[0.96]";
const section = "gutter pt-[clamp(72px,9vw,140px)]";

async function CinemaBody({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [c, t, all] = await Promise.all([getCinema(slug), getSiteMessages(locale), films()]);
  if (!c) notFound();
  const copy = hallCopy(locale);
  const n = new Intl.NumberFormat("en-IN");
  const pos = { lat: Number(c.lat), lng: Number(c.lng), name: c.name };
  const playing = all
    .filter((f) => f.status === "now_showing" && f.backdropUrl)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const info: [string, React.ReactNode][] = [
    [copy.address, c.address],
    [
      t.cinemas.hours,
      fmt(t.footer.open, {
        open: clock12(c.openingHours.open),
        close: clock12(c.openingHours.close),
      }),
    ],
    [t.cinemas.parking, tr(t.data, c.parking)],
    [t.cinemas.fnb, tr(t.data, c.fnbNote)],
    [t.cinemas.amenities, c.amenities.map((a) => tr(t.data, a)).join(" · ")],
    [t.cinemas.access, c.accessibility.map((a) => tr(t.data, a)).join(" · ")],
  ];
  const rides = [
    { href: mapsDirections(c.lat, c.lng), label: t.more.cinemas.maps },
    { href: uberLink(pos), label: t.more.cinemas.uber },
    { href: olaLink(pos), label: t.more.cinemas.ola },
  ];
  return (
    <>
      <CinemaHalls
        locale={locale}
        halls={c.screens.map((s, i) => {
          const f = playing[i % Math.max(1, playing.length)];
          return {
            id: s.id,
            name: s.name,
            formats: s.formats.map((x) => t.formatNames[x]).join(" · "),
            seats: fmt(t.cinemas.seats, { n: n.format(s.capacity) }),
            premium: s.isPremium ? t.cinemas.premium : null,
            layout: s.layout,
            film: f ? { title: f.title, still: heroUrl(f) } : null,
          };
        })}
      >
        <nav aria-label="Breadcrumb" className="text-fg-2 flex items-center gap-1.5 text-[15px]">
          <Link
            href={`/${locale}/cinemas`}
            className="hover:text-fg -my-2 py-2 font-[560] transition-colors"
          >
            {t.cinemas.allCinemas}
          </Link>
          <Icon name="right" className="size-3.5" />
          <span aria-current="page">{c.city.name[locale]}</span>
        </nav>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <h1 className="unsqueeze text-[clamp(40px,6.4vw,128px)] leading-[0.9] font-[820] tracking-[-0.045em] text-balance [font-stretch:125%]">
            {c.name.replace(/^Max Cinema /, "")}
          </h1>
          <div className="flex gap-3 max-md:w-full max-md:[&>*]:flex-1">
            <a
              href={directionsUrl(c.lat, c.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${btn} bg-fg text-[#0d0c0b] hover:bg-white`}
            >
              <Icon name="pin" />
              {t.cinemas.directions}
            </a>
            <a
              href={`tel:${c.phone.replace(/\s/g, "")}`}
              className={`${btn} glass hover:bg-fg/22 tabular-nums`}
              aria-label={`${t.cinemas.phone}: ${c.phone}`}
            >
              <Icon name="phone" />
              {c.phone}
            </a>
          </div>
        </div>
      </CinemaHalls>

      <div className="bg-bg relative">
        <section
          id="schedule"
          aria-labelledby="schedule-title"
          className={`${section} scroll-mt-0`}
        >
          <Suspense fallback={<Skeleton className="h-96 w-full rounded-[5px]" />}>
            <Schedule cinema={c} locale={locale} t={t} />
          </Suspense>
        </section>

        <section
          aria-labelledby="good-to-know"
          className={`${section} grid gap-x-[clamp(32px,6vw,112px)] gap-y-14 lg:grid-cols-[1.35fr_1fr]`}
        >
          <div>
            <h2 id="good-to-know" className="font-display text-display-m mb-6">
              {copy.about}
            </h2>
            <dl>
              {info.map(([k, v]) => (
                <div
                  key={k}
                  className="grid gap-x-8 gap-y-1 border-t border-[var(--color-line)] py-4 sm:grid-cols-[150px_1fr]"
                >
                  <dt className="text-fg-3 text-[14.5px]">{k}</dt>
                  <dd className="max-w-[56ch] text-[16.5px] leading-relaxed">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="grid content-start gap-12">
            <div>
              <h2 className="h2">{t.more.cinemas.getThere}</h2>
              <ul className="mt-3">
                {rides.map((l) => (
                  <li key={l.label} className="border-b border-[var(--color-line)]">
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex h-14 items-center justify-between text-[17px] font-[600]"
                    >
                      {l.label}
                      <Icon
                        name="external"
                        className="text-fg-3 group-hover:text-fg size-[18px] transition-colors"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="h2">{t.more.cinemas.family}</h2>
              <FamilyList info={FAMILY[c.slug] ?? NO_FAMILY} t={t.more.cinemas} />
            </div>
          </div>
        </section>
      </div>
    </>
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
  const film = new Map(list.map((f) => [f.id, f]));
  const screen = new Map(cinema.screens.map((s) => [s.id, s]));
  const days = buildDays(
    today,
    [...shows].sort((a, b) => a.screenNumber - b.screenNumber),
    locale,
    t,
    (s) => ({
      id: s.screenId,
      title: s.screenName,
      sub: (screen.get(s.screenId)?.formats ?? []).map((f) => t.formatNames[f]).join(" · "),
      citySlug: "",
    }),
    (s) => {
      const f = film.get(s.filmId);
      return f && { title: f.title, still: f.backdropUrl?.replace("/w1280/", "/w780/") ?? null };
    },
  );
  return (
    <ShowBoard
      days={days}
      t={t}
      locale={locale}
      updated={time12(new Date())}
      title={
        <h2 id="schedule-title" className="font-display text-display-m">
          {t.cinemas.schedule}
        </h2>
      }
    />
  );
}
