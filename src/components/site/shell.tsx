import Script from "next/script";
import { Suspense } from "react";
import { Toaster } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n";
import { getCommonMessages } from "@/messages/common";
import { getSiteMessages } from "@/messages/site";
import { HideOnBooking } from "./chrome";
import { cities } from "./data";
import { Shortcuts } from "./display";
import { Footer } from "./footer";
import { World } from "@/components/world";
import { Header } from "./header";
import "./home/home.css";
import "./site.css";

const BOOT = `try{var d=document.documentElement.dataset,l=localStorage;if(l.getItem('ivl:motion')==='reduced')d.motion='reduced';if(l.getItem('ivl:contrast'))d.contrast='high';if(l.getItem('ivl:read'))d.read='easy';if(/^\\/[a-z]{2}\\/kiosk/.test(location.pathname))d.kiosk='1'}catch(e){}`;

/** Site chrome: skip link, floating top bar, footer and toasts. */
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
      {/* Rendered from the [locale] root layout, where beforeInteractive belongs. */}
      {/* eslint-disable-next-line @next/next/no-before-interactive-script-outside-document */}
      <Script
        id="ivl-boot"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: BOOT }}
      />
      <a
        href="#content"
        className="bg-fg text-bg sr-only z-[100] rounded-full px-5 py-3 font-[620] focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {common.skipToContent}
      </a>
      <Suspense fallback={<div className="h-[60px] lg:h-[68px]" />}>
        <Header
          locale={locale}
          t={t.nav}
          cities={cityList.map((c) => ({ slug: c.slug, name: c.name[locale] }))}
        />
      </Suspense>
      <Suspense>
        <World />
      </Suspense>
      <div id="content" tabIndex={-1} className="relative z-[1] outline-none">
        {children}
      </div>
      <Suspense>
        <HideOnBooking>
          <Footer locale={locale} t={t} />
          <Toaster />
        </HideOnBooking>
      </Suspense>
      <Shortcuts locale={locale} t={t.more.keys} />
    </>
  );
}
