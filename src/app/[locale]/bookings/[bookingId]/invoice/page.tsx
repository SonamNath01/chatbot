import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintButton } from "@/components/booking/print-button";
import { inr, showDate, showTime } from "@/components/booking/format";
import { canAccessBooking } from "@/lib/booking/access";
import { invoiceDoc } from "@/lib/booking/invoice";
import { getBookingView } from "@/lib/booking/lookup";
import { getBookingSettings } from "@/lib/booking/settings";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Tax invoice", robots: { index: false } };

type Props = PageProps<"/[locale]/bookings/[bookingId]/invoice">;

export default function InvoicePage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="bk-page">
          <main className="bk-wrap bk-invoice-wrap" aria-busy="true">
            <span className="bk-bone h-[640px]! rounded-[18px]!" />
          </main>
        </div>
      }
    >
      <Invoice {...props} />
    </Suspense>
  );
}

async function Invoice({ params, searchParams }: Props) {
  await connection();
  const [{ locale, bookingId }, sp] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(bookingId)) notFound();
  const token = typeof sp.t === "string" ? sp.t : null;
  const { allowed } = await canAccessBooking(bookingId, token);
  const view = allowed ? await getBookingView(bookingId) : null;
  if (!view?.paidAt) notFound();
  const [t, settings] = await Promise.all([getBookingMessages(locale), getBookingSettings()]);
  const d = invoiceDoc(view, settings);
  const x = t.extra;
  const describe = (s: string) =>
    s.startsWith("Admission, ")
      ? `${x.invoiceAdmission}, ${t.map.categories[s.slice(11) as keyof typeof t.map.categories] ?? s.slice(11)}`
      : s === "Food and beverages"
        ? x.invoiceFood
        : s === "Convenience fee"
          ? t.checkout.convenience
          : s;
  const back = `/${locale}/bookings/${bookingId}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
  return (
    <div className="bk-page">
      <main id="main" className="bk-wrap bk-invoice-wrap">
        <div className="bk-invoice-tools">
          <Link href={back} className="bk-pill bk-sm">
            {t.checkout.back}
          </Link>
          <PrintButton label={x.print} />
        </div>
        <article className="bk-invoice">
          <header>
            <div>
              <p className="bk-invoice-brand">Max Cinema</p>
              <h1>{x.invoiceTitle}</h1>
            </div>
            <dl>
              <div>
                <dt>{x.invoiceNo}</dt>
                <dd>{d.number}</dd>
              </div>
              <div>
                <dt>{x.invoiceDate}</dt>
                <dd>{showDate(d.date!, locale)}</dd>
              </div>
            </dl>
          </header>
          <section className="bk-invoice-parties">
            <div>
              <h2>{x.seller}</h2>
              <p>
                <b>{d.seller.legalName}</b>
                <br />
                GSTIN {d.seller.gstin}
                <br />
                {d.seller.address}
              </p>
            </div>
            <div>
              <h2>{x.buyer}</h2>
              <p>
                <b>{d.buyer.business?.company ?? d.buyer.name ?? "—"}</b>
                {d.buyer.business && (
                  <>
                    <br />
                    GSTIN {d.buyer.business.gstin}
                  </>
                )}
                {d.buyer.email && (
                  <>
                    <br />
                    {d.buyer.email}
                  </>
                )}
                {d.buyer.phone && (
                  <>
                    <br />
                    {d.buyer.phone}
                  </>
                )}
              </p>
            </div>
          </section>
          <p className="bk-invoice-show">
            {d.booking.film} · {d.booking.cinema}, {d.booking.screen} ·{" "}
            {showDate(d.booking.startsAt, locale)} {showTime(d.booking.startsAt)} ·{" "}
            {d.booking.seats.join(", ")} · {d.booking.code}
          </p>
          <div className="bk-invoice-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{x.item}</th>
                  <th scope="col">{x.sac}</th>
                  <th scope="col">{x.qty}</th>
                  <th scope="col">{x.taxable}</th>
                  <th scope="col">{x.rate}</th>
                  <th scope="col">{x.cgst}</th>
                  <th scope="col">{x.sgst}</th>
                  <th scope="col">{x.totals}</th>
                </tr>
              </thead>
              <tbody>
                {d.lines.map((l, i) => (
                  <tr key={i}>
                    <td>{describe(l.description)}</td>
                    <td>{l.sac}</td>
                    <td>{l.qty}</td>
                    <td>{inr(l.taxablePaise)}</td>
                    <td>{l.ratePercent}%</td>
                    <td>{inr(l.cgstPaise)}</td>
                    <td>{inr(l.sgstPaise)}</td>
                    <td>{inr(l.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={3}>
                    {x.totals}
                  </th>
                  <td>{inr(d.taxablePaise)}</td>
                  <td />
                  <td>{inr(d.cgstPaise)}</td>
                  <td>{inr(d.sgstPaise)}</td>
                  <td>{inr(d.totalPaise)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {d.credits.map((c) => (
            <p key={c.kind} className="bk-invoice-note">
              {c.label}: −{inr(c.paise)}
            </p>
          ))}
          {d.extraPaidPaise > 0 && (
            <p className="bk-invoice-note">
              {x.extraPaid}: {inr(d.extraPaidPaise)}
            </p>
          )}
          <p className="bk-invoice-note">{x.placeOfSupply}</p>
        </article>
      </main>
    </div>
  );
}
