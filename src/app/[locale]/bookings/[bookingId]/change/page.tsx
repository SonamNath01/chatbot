import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChangeReview } from "@/components/booking/change-review";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Change booking", robots: { index: false } };

export default async function ChangePage({
  params,
  searchParams,
}: PageProps<"/[locale]/bookings/[bookingId]/change">) {
  const [{ locale, bookingId }, sp] = await Promise.all([params, searchParams]);
  const to = typeof sp.to === "string" ? sp.to : "";
  if (!isLocale(locale) || ![bookingId, to].every((id) => /^[0-9a-f-]{36}$/i.test(id))) notFound();
  const t = await getBookingMessages(locale);
  return (
    <div className="bk-page">
      <main id="main" className="bk-wrap max-w-xl!">
        <ChangeReview
          bookingId={bookingId}
          toShowId={to}
          token={typeof sp.t === "string" ? sp.t : null}
          locale={locale}
          t={t}
        />
      </main>
    </div>
  );
}
