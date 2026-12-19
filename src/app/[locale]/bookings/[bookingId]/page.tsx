import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { TicketView } from "@/components/booking/ticket-view";
import { isLocale } from "@/lib/i18n";
import { getCancellationPolicy } from "@/lib/settings";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Your ticket", robots: { index: false } };

async function policyTiers() {
  "use cache";
  cacheLife("minutes");
  return (await getCancellationPolicy()).tiers;
}

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<"/[locale]/bookings/[bookingId]">) {
  const [{ locale, bookingId }, sp] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(bookingId)) notFound();
  const [t, tiers] = await Promise.all([getBookingMessages(locale), policyTiers()]);
  const token = typeof sp.t === "string" ? sp.t : null;
  return (
    <TicketView
      bookingId={bookingId}
      token={token}
      fresh={sp.fresh === "1"}
      locale={locale}
      t={t}
      tiers={tiers}
    />
  );
}
