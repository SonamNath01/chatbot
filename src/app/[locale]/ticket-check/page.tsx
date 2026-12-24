import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketCheck } from "@/components/care/ticket-check";
import { Desk } from "@/components/site/desk";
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
    <Desk title={t.ticket.title} lead={t.ticket.lead}>
      <TicketCheck t={t} locale={locale} />
    </Desk>
  );
}
