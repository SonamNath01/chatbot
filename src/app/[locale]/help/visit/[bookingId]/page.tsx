import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cinema as getCinema } from "@/components/site/data";
import { Icon } from "@/components/site/icons";
import { Container, Page } from "@/components/site/page";
import { LeaveNow, ReviewForm, SeatHelp } from "@/components/site/visit";
import { Skeleton } from "@/components/ui/skeleton";
import { canAccessBooking } from "@/lib/booking/access";
import { getBookingView } from "@/lib/booking/lookup";
import { dayMonth, time12, weekday } from "@/lib/catalog/format";
import { mapsDirections } from "@/lib/catalog/geo";
import { checklist, helpWindowOpen } from "@/lib/catalog/site-rules";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

export const metadata: Metadata = { title: "Your visit", robots: { index: false } };

/** Read once per request; the page is dynamic (behind connection()). */
const requestTime = () => Date.now();

export default function VisitPage({
  params,
  searchParams,
}: PageProps<"/[locale]/help/visit/[bookingId]">) {
  return (
    <Page>
      <Container className="max-w-[1100px]">
        <Suspense fallback={<Skeleton className="mt-12 h-[70vh] rounded-[22px]" />}>
          <Body params={params} searchParams={searchParams} />
        </Suspense>
      </Container>
    </Page>
  );
}

const card = "bg-bg-1 rim rounded-[22px] p-[clamp(20px,2.6vw,34px)]";
const pill =
  "bg-fg/8 hover:bg-fg/14 inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-[600] transition-[background-color,transform] active:scale-95";

async function Body({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; bookingId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale, bookingId }, sp] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  const m = t.more.visit;
  const token = typeof sp.t === "string" ? sp.t : null;
  const { allowed } = await canAccessBooking(bookingId, token);
  const view = allowed ? await getBookingView(bookingId) : null;
  if (!view) return <NoAccess locale={locale} t={t} />;
  if (view.status !== "paid" && view.status !== "checked_in")
    return <p className="text-fg-2 pt-16 text-[17px]">{m.notValid}</p>;

  const cin = await getCinema(view.cinema.id);
  const q = token ? `?t=${encodeURIComponent(token)}` : "";
  const start = new Date(view.show.startsAt);
  const end = new Date(view.show.endsAt);
  const now = requestTime();
  const seats = view.seats.map((s) => s.label).join(", ");
  const items = checklist({
    certificate: view.film.certificate,
    format: view.show.format,
    hasWheelchairSeat: view.seats.some((s) => s.category === "wheelchair"),
  });
  const ended = end.getTime() <= now;

  return (
    <div className="pb-10">
      <div className="animate-rise pt-10 md:pt-14">
        <p className="text-fg-2 text-[15px] font-[600]">{m.title}</p>
        <h1 className="font-display text-display-l mt-2 text-balance">{view.film.title}</h1>
        <p className="text-fg-2 mt-3 text-[clamp(15.5px,1.1vw,18px)]">
          {weekday(start, locale)} {dayMonth(start, locale)} · {time12(start)} ·{" "}
          {view.cinema.name.replace(/^Max Cinema /, "")} · {view.show.screenName} ·{" "}
          {fmt(m.seats, { seats })}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href={`/${locale}/bookings/${view.id}${q}`}
            className={`${pill} bg-fg! text-[#0d0c0b] hover:bg-white!`}
          >
            <Icon name="ticket" className="size-[18px]" />
            {m.ticket}
          </Link>
          <a href={`/api/tickets/${view.id}/ics${q}`} className={pill}>
            <Icon name="clock" className="size-[18px]" />
            {m.calendar}
          </a>
          <a
            href={mapsDirections(view.cinema.lat, view.cinema.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className={pill}
          >
            <Icon name="pin" className="size-[18px]" />
            {m.directions}
          </a>
        </div>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {!ended && (
          <section aria-labelledby="leave" className={card}>
            <h2 id="leave" className="h2 mb-4">
              {m.leave}
            </h2>
            <LeaveNow
              cinema={view.cinema}
              startsAt={view.show.startsAt}
              t={m}
              locate={t.more.cinemas.useLocation}
            />
          </section>
        )}
        {!ended && (
          <section aria-labelledby="ready" className={card}>
            <h2 id="ready" className="h2 mb-4">
              {m.checklist}
            </h2>
            <ul className="grid gap-3">
              {items.map((k) => (
                <li key={k} className="flex gap-3 text-[15.5px] leading-snug">
                  <span className="bg-amber/15 text-amber mt-0.5 grid size-6 shrink-0 place-items-center rounded-full">
                    <Icon name="check" className="size-3.5" />
                  </span>
                  {fmt(m.items[k], { parking: cin ? tr(t.data, cin.parking) : "" })}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="seat-help" className={`${card} md:col-span-2`}>
          <h2 id="seat-help" className="h2">
            {m.help}
          </h2>
          <p className="text-fg-2 mt-1.5 mb-5 text-[15px]">
            {helpWindowOpen(start, end, now) ? m.helpLead : m.helpClosed}
          </p>
          {helpWindowOpen(start, end, now) && (
            <SeatHelp bookingId={view.id} token={token} seats={seats} t={m} />
          )}
          <Link
            href={`/${locale}/bookings/${view.id}${q}`}
            className="bg-bg-2 hover:bg-bg-3 mt-5 flex items-center justify-between gap-4 rounded-[18px] p-4 transition-colors"
          >
            <span>
              <span className="block text-[16px] font-[650]">{m.order}</span>
              <span className="text-fg-2 text-[14px]">{m.orderBody}</span>
            </span>
            <Icon name="right" className="size-5 shrink-0 rtl:rotate-180" />
          </Link>
        </section>

        <section aria-labelledby="rate" className={`${card} md:col-span-2`}>
          <h2 id="rate" className="h2">
            {m.review}
          </h2>
          <p className="text-fg-2 mt-1.5 mb-5 text-[15px]">
            {ended ? m.reviewLead : fmt(m.reviewLocked, { time: time12(end) })}
          </p>
          {ended && <ReviewForm bookingId={view.id} token={token} locale={locale} t={m} />}
        </section>
      </div>

      <Link
        href={`/${locale}/lost-found`}
        className="text-fg-2 hover:text-fg mt-6 inline-flex items-center gap-1.5 text-[15px] font-[580] transition-colors"
      >
        {m.lost}
        <Icon name="arrow" className="size-4 rtl:rotate-180" />
      </Link>
    </div>
  );
}

function NoAccess({ locale, t }: { locale: Locale; t: SiteMessages }) {
  return (
    <div className="max-w-xl pt-16">
      <h1 className="font-display text-display-m">{t.more.visit.noAccess}</h1>
      <p className="text-fg-2 mt-3 text-[16px]">{t.more.visit.noAccessBody}</p>
      <Link href={`/${locale}/bookings/lookup`} className={`${pill} mt-6`}>
        {t.more.visit.findBooking}
      </Link>
    </div>
  );
}
