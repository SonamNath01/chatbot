import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { cinema as getCinema, cinemas, directionsUrl, films } from "@/components/site/data";
import { FamilyList } from "@/components/site/family-list";
import { mapsDirections, olaLink, uberLink } from "@/lib/catalog/geo";
import { FAMILY, NO_FAMILY } from "@/lib/catalog/site-rules";
import { ShowtimesMatrix } from "@/components/site/film/showtimes";
import { HallPlan } from "@/components/site/hall-plan";
import { Icon } from "@/components/site/icons";
import { Container, Page } from "@/components/site/page";
import { buildDays } from "@/components/site/schedule";
import { Skeleton } from "@/components/ui/skeleton";
import { type Cinema, getShowtimes } from "@/lib/catalog";
import { posterUrl } from "@/lib/catalog/urls";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { clock12, time12 } from "@/lib/catalog/format";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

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
    <Page>
      <Suspense fallback={<CinemaSkeleton />}>
        <CinemaBody params={params} />
      </Suspense>
    </Page>
  );
}

const btn =
  "flex h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[15.5px] font-[620] whitespace-nowrap transition-[background-color,transform] duration-300 active:scale-[0.96]";

async function CinemaBody({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [c, t] = await Promise.all([getCinema(slug), getSiteMessages(locale)]);
  if (!c) notFound();
  const n = new Intl.NumberFormat("en-IN");
  const pos = { lat: Number(c.lat), lng: Number(c.lng), name: c.name };
  const main = [...c.screens].sort((a, b) => b.capacity - a.capacity)[0];
  const info: [string, React.ReactNode][] = [
    [
      t.cinemas.hours,
      <span key="h" className="tabular-nums">
        {fmt(t.footer.open, {
          open: clock12(c.openingHours.open),
          close: clock12(c.openingHours.close),
        })}
      </span>,
    ],
    [t.cinemas.fnb, tr(t.data, c.fnbNote)],
    [t.cinemas.access, c.accessibility.map((a) => tr(t.data, a)).join(" · ")],
  ];
  return (
    <Container>
      <nav
        aria-label="Breadcrumb"
        className="text-fg-3 flex items-center gap-1.5 pt-8 text-[14px] font-[560] md:pt-12"
      >
        <Link href={`/${locale}/cinemas`} className="hover:text-fg transition-colors">
          {t.cinemas.allCinemas}
        </Link>
        <Icon name="right" className="size-3.5" />
        <span aria-current="page" className="text-fg-2">
          {c.city.name[locale]}
        </span>
      </nav>

      <div className="mt-6 grid items-end gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div className="animate-rise">
          <p className="text-fg-2 mb-3 text-[15px] font-[600]">{c.city.name[locale]}</p>
          <h1 className="font-display text-display-l">{c.name.replace(/^Max Cinema /, "")}</h1>
          <p className="text-fg-2 mt-4 max-w-lg text-[clamp(15.5px,1.1vw,18px)]">{c.address}</p>
          <div className="mt-7 flex flex-wrap gap-3">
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
              className={`${btn} bg-fg/10 hover:bg-fg/18 tabular-nums`}
              aria-label={`${t.cinemas.phone}: ${c.phone}`}
            >
              <Icon name="phone" />
              {c.phone}
            </a>
          </div>
        </div>
        {main && (
          <div className="group bg-bg-1 rim hidden rounded-[22px] p-8 lg:block">
            <HallPlan layout={main.layout} />
            <p className="text-fg-2 mt-5 text-[14px]">
              {main.name} · {fmt(t.cinemas.seats, { n: n.format(main.capacity) })}
            </p>
          </div>
        )}
      </div>

      <dl className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {info.map(([k, v]) => (
          <div key={k} className="bg-bg-1 rim rounded-[18px] p-5">
            <dt className="text-fg-3 text-[13.5px] font-[560]">{k}</dt>
            <dd className="mt-2 text-[15px] leading-relaxed">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <section aria-labelledby="getting-there" className="bg-bg-1 rim rounded-[18px] p-5 md:p-6">
          <h2 id="getting-there" className="text-[18px] font-[680] [font-stretch:108%]">
            {t.more.cinemas.getThere}
          </h2>
          <p className="text-fg-2 mt-2 text-[15px] leading-relaxed">{tr(t.data, c.parking)}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {[
              {
                href: mapsDirections(c.lat, c.lng),
                label: t.more.cinemas.maps,
                icon: "pin" as const,
              },
              { href: uberLink(pos), label: t.more.cinemas.uber, icon: "arrow" as const },
              { href: olaLink(pos), label: t.more.cinemas.ola, icon: "arrow" as const },
            ].map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-fg/8 hover:bg-fg/14 inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-[600] transition-[background-color,transform] active:scale-95"
                >
                  <Icon name={l.icon} className="size-4" />
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="family" className="bg-bg-1 rim rounded-[18px] p-5 md:p-6">
          <h2 id="family" className="text-[18px] font-[680] [font-stretch:108%]">
            {t.more.cinemas.family}
          </h2>
          <FamilyList info={FAMILY[c.slug] ?? NO_FAMILY} t={t.more.cinemas} />
        </section>
      </div>

      <section aria-labelledby="screens" className="pt-[clamp(40px,5vw,72px)]">
        <div className="mb-[clamp(14px,1.4vw,22px)] flex flex-wrap items-end justify-between gap-3">
          <h2 id="screens" className="h2">
            {t.cinemas.screensTitle}
          </h2>
          <p className="text-fg-2 text-[15px]">
            {fmt(t.cinemas.screens, { n: c.screens.length })} ·{" "}
            {fmt(t.cinemas.seats, { n: n.format(c.screens.reduce((a, s) => a + s.capacity, 0)) })}
          </p>
        </div>
        <ul className="grid gap-[clamp(12px,1.2vw,22px)] sm:grid-cols-2 lg:grid-cols-3">
          {c.screens.map((s) => (
            <li
              key={s.id}
              className="group bg-bg-1 rim hover:bg-bg-2 rounded-[22px] p-[clamp(18px,1.6vw,26px)] transition-colors duration-400"
            >
              <HallPlan layout={s.layout} className="mb-5" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[19px] font-[680] tracking-[-0.015em] [font-stretch:110%]">
                    {s.name}
                  </h3>
                  <p className="text-fg-2 mt-0.5 text-[14px]">
                    {s.formats.map((f) => t.formatNames[f]).join(" · ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[15px] font-[600] tabular-nums">{n.format(s.capacity)}</p>
                  {s.isPremium && (
                    <p className="text-amber mt-0.5 text-[13px] font-[600]">{t.cinemas.premium}</p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="schedule"
        aria-labelledby="schedule-title"
        className="scroll-mt-20 pt-[clamp(40px,5vw,72px)]"
      >
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-[22px]" />}>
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
      name: f.certificate,
      citySlug: "",
      sub: tr(t.langs, s.language),
      image: f.posterUrl?.startsWith("https://image.tmdb.org/") ? posterUrl(f) : null,
    };
  });
  return (
    <ShowtimesMatrix
      days={days}
      t={t}
      locale={locale}
      updated={time12(new Date())}
      title={
        <h2 id="schedule-title" className="h2">
          {t.cinemas.schedule}
        </h2>
      }
    />
  );
}

function CinemaSkeleton() {
  return (
    <Container aria-busy="true">
      <Skeleton className="mt-12 h-4 w-40" />
      <Skeleton className="mt-8 h-20 w-3/5" />
      <Skeleton className="mt-4 h-5 w-2/5" />
      <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-[18px]" />
        ))}
      </div>
    </Container>
  );
}
