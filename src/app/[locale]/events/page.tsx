import type { Metadata } from "next";
import Image from "next/image";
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
      <Container>
        <PageHead title={t.more.events.title} lead={t.more.events.lead}>
          <Link
            href={`/${locale}/private-screenings`}
            className="bg-fg/8 hover:bg-fg/14 inline-flex h-11 items-center gap-2 self-start rounded-full px-5 text-[15px] font-[600] transition-[background-color,transform] active:scale-95 md:self-end"
          >
            {t.more.events.private}
            <Icon name="arrow" className="size-4 rtl:rotate-180" />
          </Link>
        </PageHead>
        <Suspense fallback={<Skeleton className="mt-10 h-96 rounded-[22px]" />}>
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
  if (!cards.length)
    return <EmptyState art="ticket" title={m.empty} className="bg-bg-1 rim mt-10 rounded-[22px]" />;
  return (
    <ul className="mt-10 grid gap-[clamp(12px,1.2vw,22px)] sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((c, i) => (
        <li
          key={c.showId}
          className="animate-rise"
          style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
        >
          <Link
            href={`/${locale}/book/${c.showId}`}
            className="group bg-bg-1 rim hover:bg-bg-2 grid grid-cols-[92px_1fr] gap-4 rounded-[22px] p-3.5 transition-[background-color,transform] duration-300 active:scale-[0.985]"
          >
            <div className="bg-bg-2 relative aspect-[2/3] overflow-hidden rounded-[12px]">
              <Image
                src={c.poster}
                alt=""
                fill
                sizes="92px"
                unoptimized={!c.poster.startsWith("https://image.tmdb.org/")}
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
            </div>
            <div className="flex min-w-0 flex-col py-1">
              {c.kind && (
                <span className="bg-amber text-amber-ink self-start rounded-full px-2.5 py-0.5 text-[12.5px] font-[680]">
                  {m.kinds[c.kind] ?? c.kind}
                </span>
              )}
              <h2 className="mt-2 text-[17px] leading-tight font-[680] [font-stretch:108%]">
                {c.filmTitle}
              </h2>
              {c.host && <p className="text-fg-2 mt-0.5 truncate text-[14px]">{c.host}</p>}
              <p className="text-fg-2 mt-1 text-[14px]">
                {weekday(c.startsAt, locale)} {dayMonth(c.startsAt, locale)} · {time12(c.startsAt)}
              </p>
              <p className="text-fg-3 truncate text-[13.5px]">
                {c.cinema.replace(/^Max Cinema /, "")} · {c.screen}
              </p>
              <p className="mt-auto flex items-center justify-between gap-3 pt-2 text-[14px] font-[600]">
                <span className="tabular-nums">
                  {c.fromPaise > 0 && fmt(m.from, { price: inr(c.fromPaise) })}
                </span>
                <span className={c.seatsLeft < 30 ? "text-amber" : "text-fg-3"}>
                  {fmt(m.seatsLeft, { n: c.seatsLeft })}
                </span>
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
