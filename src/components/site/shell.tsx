import Script from "next/script";
import { Suspense } from "react";
import { Toaster } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n";
import { getCommonMessages } from "@/messages/common";
import { getSiteMessages } from "@/messages/site";
import { HideOnBooking } from "./chrome";
import { cities } from "./data";
import { Footer } from "./footer";
import { Header } from "./header";
import { Opening, OPENING_SCRIPT } from "./opening";
import { SmoothScroll } from "./smooth-scroll";
import "./site.css";

/** Site chrome: skip link, opening sequence, header, footer, smooth scroll and toasts. */
export async function SiteShell({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: Locale;
}) {
  const [t, common, cityList] = await Promise.all([
    getSiteMessages(locale),
    getCommonMessages(locale),
    cities(),
  ]);
  return (
    <>
      <Script
        id="ivl-boot"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: OPENING_SCRIPT }}
      />
      <a
        href="#content"
        className="bg-ink text-paper sr-only z-[100] px-4 py-3 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {common.skipToContent}
      </a>
      <Opening t={t.opening} />
      <Suspense fallback={<div className="h-14 border-b border-[var(--line)] md:h-16" />}>
        <Header
          locale={locale}
          t={t.nav}
          cities={cityList.map((c) => ({ slug: c.slug, name: c.name[locale] }))}
        />
      </Suspense>
      <div id="content" tabIndex={-1} className="outline-none">
        {children}
      </div>
      <Suspense>
        <HideOnBooking>
          <Footer locale={locale} t={t} />
        </HideOnBooking>
        <SmoothScroll />
        <HideOnBooking>
          <Toaster />
        </HideOnBooking>
      </Suspense>
    </>
  );
}
