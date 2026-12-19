import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharePay } from "@/components/booking/share-pay";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Pay your share", robots: { index: false } };

export default async function SharePage({
  params,
  searchParams,
}: PageProps<"/[locale]/book/share/[shareId]">) {
  const [{ locale, shareId }, sp] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(shareId) || typeof sp.t !== "string")
    notFound();
  const t = await getBookingMessages(locale);
  return (
    <div className="bk-page">
      <main id="main" className="bk-wrap max-w-lg!">
        <SharePay shareId={shareId} token={sp.t} locale={locale} t={t} />
      </main>
    </div>
  );
}
