import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Checkout, type OfferChip } from "@/components/booking/checkout";
import type { FnbItem } from "@/components/booking/snacks";
import { otpDeliverable } from "@/lib/booking/otp";
import { getBookingSettings } from "@/lib/booking/settings";
import { demoMode } from "@/lib/demo";
import { listActiveOffers, listFnb } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";
import { loadShow } from "../show";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

async function menu(locale: Locale): Promise<{ fnb: FnbItem[]; offers: OfferChip[] }> {
  "use cache";
  cacheLife("minutes");
  const [items, offers] = await Promise.all([listFnb(), listActiveOffers()]);
  return {
    fnb: items
      .map((i) => ({
        id: i.id,
        slug: i.slug,
        name: i.name[locale] || i.name.en,
        description: i.description[locale] || i.description.en,
        pricePaise: i.pricePaise,
        isCombo: i.isCombo,
        veg: i.veg,
      }))
      .sort((a, b) => Number(b.isCombo) - Number(a.isCombo)),
    offers: offers.map((o) => ({ code: o.code, title: o.title[locale] || o.title.en })),
  };
}

async function payOptions() {
  "use cache";
  cacheLife("minutes");
  const s = await getBookingSettings();
  return {
    otp: s.otpRequired && otpDeliverable(),
    demo: demoMode(),
    preShowMinutes: s.preShowMinutes,
    counter: { enabled: s.payAtCounter.enabled, holdMinutes: s.payAtCounter.holdMinutes },
    split: { enabled: s.split.enabled, maxShares: s.split.maxShares },
  };
}

export default async function CheckoutPage({
  params,
}: PageProps<"/[locale]/book/[showId]/checkout">) {
  const { locale: l, showId } = await params;
  const { locale, show } = await loadShow(l, showId);
  const [t, { fnb, offers }, options] = await Promise.all([
    getBookingMessages(locale),
    menu(locale),
    payOptions(),
  ]);
  return <Checkout show={show} locale={locale} t={t} fnb={fnb} offers={offers} options={options} />;
}
