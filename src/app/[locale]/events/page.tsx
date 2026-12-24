import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Icon } from "@/components/site/icons";
import { Container, Page, PageHead } from "@/components/site/page";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listEventShows } from "@/lib/booking/events";
import { dayMonth, inr, time12, weekday } from "@/lib/catalog/format";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/events">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.events.title, description: t.more.events.lead };
}

export default async function EventsPage({ params }: PageProps<"/[locale]/events">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  return (
    <Page>
      <Container className="clear-maxi">
        <PageHead title={t.more.events.title} lead={t.more.events.lead}>
          <Link
            href={`/${locale}/private-screenings`}
            className="bg-fg/8 hover:bg-fg/14 inline-flex h-11 items-center gap-2 self-start rounded-full px-5 text-[15px] font-[600] transition-[background-color,transform] active:scale-95 md:self-end"
          >
            {t.more.events.private}
            <Icon name="arrow" className="size-4 rtl:rotate-180" />
          </Link>
        </PageHead>
        <Suspense fallback={<Skeleton className="mt-10 h-96 rounded-[5px]" />}>
          <List locale={locale} t={t} />
        </Suspense>
      </Container>
    </Page>
  );
}

async function List({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const cards = await listEventShows();
  const m = t.more.events;
  if (!cards.length) return <EmptyState art="ticket" title={m.empty} className="mt-10" />;
  const events = Map.groupBy(cards, (c) => `${c.filmTitle}|${c.startsAt}`);
  return (
    <ul className="mt-[clamp(36px,4.5vw,72px)]">
      {[...events.values()].map((places) => {
        const e = places[0];
        return (
          <li
            key={e.showId}
            className="grid gap-x-[clamp(24px,3.4vw,72px)] gap-y-6 border-t border-[var(--color-line)] py-[clamp(28px,3vw,52px)] md:grid-cols-[clamp(130px,13vw,240px)_minmax(0,1.25fr)_minmax(0,1fr)]"
          >
            <p className="flex items-baseline gap-3 md:block">
              <span className="block text-[clamp(54px,6.2vw,124px)] leading-[0.8] font-[820] tracking-[-0.06em] [font-stretch:125%]">
                {Number(istDateKey(new Date(e.startsAt)).slice(8))}
              </span>
              <span className="text-[16px] font-[600] md:mt-4 md:block">
                {weekday(e.startsAt, locale)} {dayMonth(e.startsAt, locale).replace(/^\d+\s*/, "")}
                <span className="text-fg-2 font-[500]"> · {time12(e.startsAt)}</span>
              </span>
            </p>
            <div>
              {e.kind && (
                <p className="text-amber flex items-center gap-2.5 text-[15px] font-[620]">
                  <i
                    aria-hidden
                    className="bg-amber h-1 w-4 rounded-full shadow-[0_5px_12px_-1px_rgb(243_182_91/0.55)]"
                  />
                  {m.kinds[e.kind] ?? e.kind}
                </p>
              )}
              <h2 className="mt-2 text-[clamp(24px,2.5vw,48px)] leading-[1.04] font-[760] tracking-[-0.028em] text-balance [font-stretch:114%]">
                {e.filmTitle}
              </h2>
              {e.host && <p className="text-fg-2 mt-2 text-[16px]">{e.host}</p>}
            </div>
            <ul className="self-start">
              {places.map((c) => (
                <li key={c.showId} className="border-[var(--color-line)] not-first:border-t">
                  <Link
                    href={`/${locale}/book/${c.showId}`}
                    className="group flex min-h-16 items-center justify-between gap-4 py-2.5"
                  >
                    <span>
                      <span className="block text-[17px] font-[640]">
                        {c.cinema.replace(/^Max Cinema /, "")}
                        <span className="text-fg-2 font-[500]"> · {c.screen}</span>
                      </span>
                      <span className="text-fg-2 mt-0.5 block text-[14.5px]">
                        {c.fromPaise > 0 && `${fmt(m.from, { price: inr(c.fromPaise) })} · `}
                        <span className={c.seatsLeft < 30 ? "text-amber" : undefined}>
                          {fmt(m.seatsLeft, { n: c.seatsLeft })}
                        </span>
                      </span>
                    </span>
                    <Icon
                      name="arrow"
                      className="text-fg-2 group-hover:text-fg size-5 shrink-0 transition-transform duration-500 group-hover:translate-x-1.5 rtl:rotate-180"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
