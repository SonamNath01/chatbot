import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { films } from "@/components/site/data";
import { festivalLeads, FestivalStrip } from "@/components/site/festival-card";
import { Container, Page, PageHead } from "@/components/site/page";
import { Skeleton } from "@/components/ui/skeleton";
import { dayMonth } from "@/lib/catalog/format";
import { festivalsInOrder } from "@/lib/catalog/site-rules";
import { heroUrl } from "@/lib/catalog/urls";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/festivals">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.festivals.title, description: t.more.festivals.lead };
}

export default async function FestivalsPage({ params }: PageProps<"/[locale]/festivals">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  return (
    <Page>
      <Container>
        <PageHead title={t.more.festivals.title} lead={t.more.festivals.lead} />
      </Container>
      <Suspense fallback={<Skeleton className="mt-10 h-[84svh]" />}>
        <List locale={locale} t={t} />
      </Suspense>
    </Page>
  );
}

const festivalState = (from: string, to: string, today: string, t: SiteMessages) =>
  today >= from && today <= to
    ? t.more.festivals.onNow
    : from.slice(0, 4) === today.slice(0, 4) || from < `${Number(today.slice(0, 4)) + 1}-03-31`
      ? t.more.festivals.upcoming
      : t.more.festivals.later;

async function List({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const today = istDateKey();
  const leads = festivalLeads(await films());
  return (
    <ul className="fests mt-10">
      {festivalsInOrder(today).map((f) => {
        const lead = leads.get(f.slug);
        return (
          <li key={f.slug}>
            <FestivalStrip
              href={`/${locale}/festivals/${f.slug}`}
              name={f.name[locale]}
              dates={fmt(t.more.festivals.dates, {
                from: dayMonth(f.from, locale),
                to: dayMonth(f.to, locale),
              })}
              state={festivalState(f.from, f.to, today, t)}
              blurb={f.blurb[locale]}
              image={lead ? heroUrl(lead) : null}
            />
          </li>
        );
      })}
    </ul>
  );
}
