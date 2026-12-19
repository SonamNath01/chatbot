import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketCheck } from "@/components/care/ticket-check";
import { Container, Page, PageHead } from "@/components/site/page";
import { isLocale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/ticket-check">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getCareMessages(locale);
  return { title: t.ticket.title, description: t.ticket.lead };
}

export default async function TicketCheckPage({ params }: PageProps<"/[locale]/ticket-check">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getCareMessages(locale);
  return (
    <Page>
      <Container className="max-w-[1100px]">
        <PageHead title={t.ticket.title} lead={t.ticket.lead} />
        <div className="mt-10">
          <TicketCheck t={t} locale={locale} />
        </div>
      </Container>
    </Page>
  );
}
