import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { EnquiryForm } from "@/components/booking/enquiry-form";
import { Container, Page, PageHead } from "@/components/site/page";
import { listCinemas } from "@/lib/catalog";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Private screenings and parties" };

async function cinemas() {
  "use cache";
  cacheLife("hours");
  return (await listCinemas()).map((c) => ({ id: c.id, name: c.name }));
}

export default async function PrivatePage({ params }: PageProps<"/[locale]/book/private">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getBookingMessages(locale), cinemas()]);
  return (
    <Page>
      <Container className="pb-24">
        <PageHead title={t.extra.privateTitle} lead={t.extra.privateBody} />
        <EnquiryForm cinemas={list} t={t.extra} />
      </Container>
    </Page>
  );
}
