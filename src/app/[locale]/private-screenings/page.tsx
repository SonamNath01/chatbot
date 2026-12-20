import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnquiryForm } from "@/components/booking/enquiry-form";
import { cinemas } from "@/components/site/data";
import { Container, Page, PageHead } from "@/components/site/page";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";
import { getSiteMessages } from "@/messages/site";
import "@/components/booking/booking.css";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/private-screenings">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.private.title, description: t.more.private.lead };
}

export default async function PrivateScreeningsPage({
  params,
}: PageProps<"/[locale]/private-screenings">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, b, list] = await Promise.all([
    getSiteMessages(locale),
    getBookingMessages(locale),
    cinemas(),
  ]);
  return (
    <Page>
      <Container className="max-w-[1100px]">
        <PageHead title={t.more.private.title} lead={t.more.private.lead} />
        <div className="mt-8">
          <EnquiryForm cinemas={list.map((c) => ({ id: c.id, name: c.name }))} t={b.extra} />
        </div>
      </Container>
    </Page>
  );
}
