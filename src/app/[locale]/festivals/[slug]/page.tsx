import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FilmCard } from "@/components/poster";
import { CopyCode } from "@/components/site/copy-code";
import { films } from "@/components/site/data";
import { festivalOffers } from "@/components/site/extras";
import { Icon } from "@/components/site/icons";
import { Container, Page } from "@/components/site/page";
import { dayMonth } from "@/lib/catalog/format";
import { FESTIVALS, festivalLineup } from "@/lib/catalog/site-rules";
import { heroUrl } from "@/lib/catalog/urls";
import { fmt, isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export function generateStaticParams() {
  return FESTIVALS.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/festivals/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const f = FESTIVALS.find((x) => x.slug === slug);
  if (!f || !isLocale(locale)) return {};
  return { title: f.name[locale], description: f.blurb[locale] };
}

export default function FestivalPage({ params }: PageProps<"/[locale]/festivals/[slug]">) {
  return (
    <Page bleed>
      <Suspense fallback={<div className="bg-bg-1 h-[clamp(420px,62svh,720px)]" />}>
        <Body params={params} />
      </Suspense>
    </Page>
  );
}

async function Body({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const f = FESTIVALS.find((x) => x.slug === slug);
  if (!isLocale(locale) || !f) notFound();
  const [t, all, offers] = await Promise.all([getSiteMessages(locale), films(), festivalOffers()]);
  const lineup = festivalLineup(f, all);
  const offer = offers.find((o) => o.code === f.offer);
  const hero = lineup.find((x) => x.backdropUrl);
  const m = t.more.festivals;
  return (
    <>
      <section className="relative isolate flex min-h-[clamp(420px,62svh,720px)] items-end overflow-hidden pb-[clamp(32px,5vw,64px)]">
        {hero && (
          <Image
            src={heroUrl(hero)}
            alt=""
            fill
            priority
            sizes="100vw"
            className="settle -z-10 object-cover object-[50%_30%]"
          />
        )}
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,var(--color-bg)_0%,rgb(10_10_9/0.6)_40%,rgb(10_10_9/0.25)_100%),linear-gradient(90deg,rgb(10_10_9/0.7)_0%,transparent_60%)]"
        />
        <Container>
          <Link
            href={`/${locale}/festivals`}
            className="text-fg-2 hover:text-fg mb-5 inline-flex items-center gap-1.5 text-[14.5px] font-[580] transition-colors"
          >
            <Icon name="left" className="size-4 rtl:rotate-180" />
            {m.all}
          </Link>
          <h1 className="font-display text-display-xl animate-rise">{f.name[locale]}</h1>
          <p className="text-amber animate-rise mt-3 text-[16px] font-[640] [animation-delay:60ms]">
            {fmt(m.dates, { from: dayMonth(f.from, locale), to: dayMonth(f.to, locale) })}
          </p>
          <p className="text-fg-2 animate-rise mt-3 max-w-[56ch] text-[clamp(15.5px,1.1vw,18px)] [animation-delay:120ms]">
            {f.blurb[locale]}
          </p>
        </Container>
      </section>
      <Container>
        {offer && (
          <section
            aria-labelledby="offer"
            className="bg-bg-1 rim grid gap-5 rounded-[22px] p-[clamp(20px,3vw,40px)] md:grid-cols-[auto_1fr_auto] md:items-center"
          >
            <span className="text-amber text-[clamp(52px,5vw,88px)] leading-[0.9] font-[800] tracking-[-0.05em] [font-stretch:125%]">
              {offer.benefit.type === "percent" ? `${offer.benefit.percent}%` : "₹"}
            </span>
            <div>
              <p className="text-fg-3 text-[13.5px] font-[600]">{m.offer}</p>
              <h2 id="offer" className="mt-1 text-[20px] font-[680]">
                {offer.title[locale]}
              </h2>
              <p className="text-fg-2 mt-1 text-[15px]">{offer.description[locale]}</p>
              <p className="text-fg-3 mt-2 text-[13.5px]">
                {fmt(m.validFrom, { date: dayMonth(offer.validFrom, locale) })}
              </p>
            </div>
            <CopyCode code={offer.code} copy={t.offers.copy} copied={t.offers.copied} />
          </section>
        )}
        <section aria-labelledby="lineup" className="pt-[clamp(40px,5vw,72px)]">
          <h2 id="lineup" className="h2">
            {m.lineup}
          </h2>
          <p className="text-fg-2 mt-1.5 text-[15px]">
            {lineup.length ? m.lineupNote : m.lineupEmpty}
          </p>
          <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4 2xl:grid-cols-6">
            {lineup.map((x) => (
              <li key={x.id}>
                <FilmCard film={x} locale={locale} t={t} />
              </li>
            ))}
          </ul>
        </section>
      </Container>
    </>
  );
}
