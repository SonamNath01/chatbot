import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Kiosk } from "@/components/site/kiosk";
import { isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export const metadata: Metadata = { title: "Ask Maxi", robots: { index: false } };

export default async function KioskPage({ params }: PageProps<"/[locale]/kiosk">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  return <Kiosk locale={locale} t={t.more.kiosk} />;
}
