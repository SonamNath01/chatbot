import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { TicketView } from "@/components/booking/ticket-view";
import { getBookingSettings } from "@/lib/booking/settings";
import { listFnb } from "@/lib/catalog";
import { isLocale, type Locale } from "@/lib/i18n";
import { getCancellationPolicy } from "@/lib/settings";
import { getBookingMessages } from "@/messages/booking";
import { getSiteMessages } from "@/messages/site";

export const metadata: Metadata = { title: "Your ticket", robots: { index: false } };

async function policyTiers() {
  "use cache";
  cacheLife("minutes");
  return (await getCancellationPolicy()).tiers;
}

async function snackMenu(locale: Locale) {
  "use cache";
  cacheLife("minutes");
  const [items, s] = await Promise.all([listFnb(), getBookingSettings()]);
  return {
    menu: items
      .filter((i) => !i.isCombo)
      .map((i) => ({
        id: i.id,
        slug: i.slug,
        name: i.name[locale] || i.name.en,
        description: i.description[locale] || i.description.en,
        pricePaise: i.pricePaise,
        isCombo: i.isCombo,
        veg: i.veg,
      })),
    opts: { preShowMinutes: s.preShowMinutes, cutoffMinutes: s.intervalOrderCutoffMinutes },
  };
}

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<"/[locale]/bookings/[bookingId]">) {
  const [{ locale, bookingId }, sp] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(bookingId)) notFound();
  const [t, site, tiers, { menu, opts }] = await Promise.all([
    getBookingMessages(locale),
    getSiteMessages(locale),
    policyTiers(),
    snackMenu(locale),
  ]);
  const token = typeof sp.t === "string" ? sp.t : null;
  return (
    <TicketView
      bookingId={bookingId}
      token={token}
      fresh={sp.fresh === "1"}
      locale={locale}
      t={t}
      tiers={tiers}
      menu={menu}
      opts={opts}
      langs={site.langs}
      visit={{ ...site.more.visit, locate: site.more.cinemas.useLocation }}
    />
  );
}
