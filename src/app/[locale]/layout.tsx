import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { fontVariables } from "@/app/fonts";
import { ChatWidget } from "@/components/chat/widget";
import { SiteShell } from "@/components/site/shell";
import { isLocale, LOCALES } from "@/lib/i18n";
import "../globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Interval — Cinemas in Ahmedabad, Surat, Vadodara & Rajkot",
    template: "%s · Interval",
  },
  description:
    "Book films at Interval cinemas: Vistara large-format, Rumble motion seats and recliner lounges across Gujarat.",
};

export const viewport: Viewport = { themeColor: "#0a0a09", width: "device-width", initialScale: 1 };

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} className={fontVariables} data-house="up" suppressHydrationWarning>
      <body>
        <SiteShell locale={locale}>{children}</SiteShell>
        <ChatWidget locale={locale} />
      </body>
    </html>
  );
}
