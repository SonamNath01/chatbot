import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { fontVariables } from "@/app/fonts";
import { Suspense } from "react";
import { PwaRegister } from "@/components/account/pwa";
import { SiteExtras } from "@/components/admin/site-extras";
import { ChatWidget } from "@/components/chat/widget";
import { SiteShell } from "@/components/site/shell";
import { Telemetry } from "@/components/site/telemetry";
import { dirOf } from "@/lib/catalog/site-rules";
import { isLocale, LOCALES } from "@/lib/i18n";
import "../globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Max Cinema — Cinemas in Ahmedabad, Surat, Vadodara & Rajkot",
    template: "%s · Max Cinema",
  },
  description:
    "Book films at Max Cinema: Vistara large-format, Rumble motion seats and recliner lounges across Gujarat.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#0a0a09", width: "device-width", initialScale: 1 };

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html
      lang={locale}
      dir={dirOf(locale)}
      className={fontVariables}
      data-house="up"
      suppressHydrationWarning
    >
      <body>
        <Suspense>
          <SiteExtras locale={locale} />
        </Suspense>
        <SiteShell locale={locale}>{children}</SiteShell>
        <ChatWidget locale={locale} />
        <PwaRegister />
        <Suspense>
          <Telemetry />
          {process.env.VERCEL && (
            <>
              <Analytics />
              <SpeedInsights />
            </>
          )}
        </Suspense>
      </body>
    </html>
  );
}
