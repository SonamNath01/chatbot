import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { ShowCards } from "@/components/booking/show-cards";
import { Container, Page, PageHead } from "@/components/site/page";
import { EmptyState } from "@/components/ui/empty-state";
import { listEventShows } from "@/lib/booking/events";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Live events" };

async function events() {
  "use cache";
  cacheLife("minutes");
  return listEventShows();
}

export default async function EventsPage({ params }: PageProps<"/[locale]/book/events">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, cards] = await Promise.all([getBookingMessages(locale), events()]);
  return (
    <Page>
      <Container className="pb-24">
        <PageHead title={t.extra.eventsTitle} lead={t.extra.eventsBody} />
        {cards.length ? (
          <ShowCards cards={cards} locale={locale} t={t} />
        ) : (
          <EmptyState art="ticket" title={t.extra.eventsEmpty} className="mt-10" />
        )}
      </Container>
    </Page>
  );
}
