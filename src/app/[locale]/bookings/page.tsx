import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MyBookings } from "@/components/booking/lookup";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "My bookings", robots: { index: false } };

export default async function Page({ params }: PageProps<"/[locale]/bookings">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <MyBookings locale={locale} t={await getBookingMessages(locale)} />;
}
