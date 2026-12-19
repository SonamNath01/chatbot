import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { ShowCards } from "@/components/booking/show-cards";
import { Container, Page, PageHead } from "@/components/site/page";
import { EmptyState } from "@/components/ui/empty-state";
import { listLastMinuteDeals } from "@/lib/booking/events";
import { fmt, isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Last-minute deals" };

async function deals() {
  "use cache";
  cacheLife("minutes");
  return listLastMinuteDeals();
}

export default async function DealsPage({ params }: PageProps<"/[locale]/book/deals">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, { cards, hours, percent }] = await Promise.all([getBookingMessages(locale), deals()]);
  return (
    <Page>
      <Container className="pb-24">
        <PageHead
          title={t.extra.dealsTitle}
          lead={fmt(t.extra.dealsBody, { h: hours, pct: percent })}
        />
        {cards.length ? (
          <ShowCards cards={cards} locale={locale} t={t} />
        ) : (
          <EmptyState art="seats" title={t.extra.dealsEmpty} className="mt-10" />
        )}
      </Container>
    </Page>
  );
}
