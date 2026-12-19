import "server-only";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getBookingView, type BookingView } from "@/lib/booking/lookup";
import { signBookingAccess } from "@/lib/booking/tickets";
import { formatINR } from "@/lib/money";
import { fmtIST } from "@/lib/time";
import { appUrl, links } from "@/lib/whatsapp/outbound";
import {
  buttons,
  cta,
  localeFor,
  reminderTemplate,
  when,
  type WAMessage,
} from "@/lib/whatsapp/payloads";
import { fill, notifyCopy, type NotifyCopy } from "./copy";
import { notify, template } from "./send";

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Plain transactional email: dark header band, one message, one button. */
export function mailHtml(title: string, body: string, button?: { text: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f1ea;padding:28px 12px;font-family:Helvetica,Arial,sans-serif;color:#131311">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fff;border-radius:18px;overflow:hidden">
<tr><td style="background:#0a0a09;color:#f4f1ea;padding:22px 26px;font-size:15px;font-weight:700">Max Cinema</td></tr>
<tr><td style="padding:26px 26px 8px;font-size:24px;font-weight:800;line-height:1.15">${esc(title)}</td></tr>
<tr><td style="padding:6px 26px 22px;font-size:15px;line-height:1.55;color:#3d3c39">${esc(body)}</td></tr>
${button ? `<tr><td style="padding:0 26px 28px"><a href="${esc(button.url)}" style="display:inline-block;background:#f3b65b;color:#1d1407;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">${esc(button.text)}</a></td></tr>` : ""}
</table></body></html>`;
}

const vars = (v: BookingView, l: string) => ({
  film: v.film.title,
  when: when(v.show.startsAt, l as never),
  time: fmtIST(v.show.startsAt, "h:mm a"),
  cinema: v.cinema.name,
  screen: v.show.screenName,
  seats: v.seats.map((s) => s.label).join(", "),
  code: v.code,
});
const ticketUrl = (v: BookingView, l: string) => links.booking!(v.id, localeFor(l as never));
const pdfUrl = (v: BookingView) =>
  `${appUrl()}/api/tickets/${v.id}/pdf?t=${signBookingAccess(v.id, 7 * 86400)}`;

/** One booking-related message on WhatsApp, SMS backup, push and (optionally) email. */
function bookingMessage(
  v: BookingView,
  kind: string,
  key: string,
  build: (
    t: NotifyCopy,
    x: ReturnType<typeof vars>,
  ) => { title: string; body: string; sms?: string; extra?: WAMessage[] },
  opts: { email?: boolean; templateName?: string; button?: "ticket" | "book" } = {},
) {
  const l = localeFor(v.language as never);
  const t = notifyCopy(l);
  const x = vars(v, l);
  const m = build(t, x);
  const url = opts.button === "book" ? `${appUrl()}/${l}/book/${v.show.id}` : ticketUrl(v, l);
  const label = opts.button === "book" ? t.bookNow : t.viewTicket;
  return notify({
    key,
    kind,
    language: l,
    phone: v.contact.phone,
    email: opts.email ? v.contact.email : null,
    wa: [cta({ body: m.body, text: label, url }), ...(m.extra ?? [])],
    template: opts.templateName
      ? template(opts.templateName, l, [m.body], url.replace(`${appUrl()}/`, ""))
      : undefined,
    sms: m.sms ?? m.body,
    push: { title: m.title, body: m.body, url },
    mail: opts.email
      ? { subject: m.title, html: mailHtml(m.title, m.body, { text: label, url }) }
      : undefined,
  });
}

/* ---------- Booking life cycle ---------- */

/** PDF ticket on WhatsApp, SMS backup and a push, on top of the existing WhatsApp ticket and email. */
export async function sendConfirmationExtras(v: BookingView) {
  return bookingMessage(v, "confirmation", `confirm:${v.id}`, (t, x) => ({
    title: t.confirmTitle,
    body: fill(t.confirmPush, x),
    sms: fill(t.confirmSms, { ...x, url: ticketUrl(v, v.language) }),
    extra: [
      {
        type: "document",
        document: { link: pdfUrl(v), filename: `${v.code}.pdf`, caption: t.confirmPdf },
      },
    ],
  }));
}

async function paidBookingIds(where: ReturnType<typeof and>) {
  const rows = await db
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(where)
    .limit(500);
  return rows.map((r) => r.id);
}

async function eachView(ids: string[], fn: (v: BookingView) => Promise<unknown>) {
  let n = 0;
  for (const id of ids) {
    const v = await getBookingView(id);
    if (v && (await fn(v))) n++;
  }
  return n;
}

const NOT_SENT = (prefix: string) =>
  sql`not exists (select 1 from notifications n where n.key = ${prefix} || ${schema.bookings.id}::text)`;

/** 3 hours before the show. */
export async function sweepReminders(now = new Date()) {
  const ids = await paidBookingIds(
    and(
      inArray(schema.bookings.status, ["paid"]),
      gt(schema.shows.startsAt, new Date(now.getTime() + 20 * 60_000)),
      lt(schema.shows.startsAt, new Date(now.getTime() + 3 * 3600_000)),
      eq(schema.shows.status, "scheduled"),
      sql`${schema.bookings.contactPhone} is not null`,
      NOT_SENT("reminder:"),
    ),
  );
  return eachView(ids, (v) => {
    const l = localeFor(v.language as never);
    return notify({
      key: `reminder:${v.id}`,
      kind: "reminder",
      language: l,
      phone: v.contact.phone,
      wa: [
        cta({
          body: fill(notifyCopy(l).reminder, vars(v, l)),
          text: notifyCopy(l).viewTicket,
          url: ticketUrl(v, l),
        }),
      ],
      template: reminderTemplate({
        language: l,
        film: v.film.title,
        startsAt: v.show.startsAt,
        cinema: v.cinema.name,
        seats: v.seats.map((s) => s.label),
        code: v.code,
        linkSuffix: ticketUrl(v, l).replace(`${appUrl()}/`, ""),
      }),
      sms: fill(notifyCopy(l).reminder, vars(v, l)),
      push: {
        title: fill(notifyCopy(l).reminderTitle, vars(v, l)),
        body: fill(notifyCopy(l).reminder, vars(v, l)),
        url: ticketUrl(v, l),
      },
    });
  });
}

/** Cancellation notices with amount and reference, then "refund credited" once the gateway settles. */
export async function sweepRefundNotices(now = new Date()) {
  const since = new Date(now.getTime() - 7 * 86400_000);
  const cancelled = await paidBookingIds(
    and(
      inArray(schema.bookings.status, ["cancelled", "refunded"]),
      gt(schema.bookings.cancelledAt, since),
      eq(schema.shows.status, "scheduled"),
      NOT_SENT("cancelled:"),
    ),
  );
  const a = await eachView(cancelled, async (v) => {
    const wallet = await db.query.accountLedger.findFirst({
      where: eq(schema.accountLedger.key, `wallet-refund:${v.id}`),
    });
    return bookingMessage(
      v,
      "cancelled",
      `cancelled:${v.id}`,
      (t, x) => ({
        title: t.cancelledTitle,
        body: wallet
          ? fill(t.walletRefund, { ...x, amount: formatINR(wallet.delta) })
          : v.refund
            ? fill(t.cancelled, {
                ...x,
                amount: formatINR(v.refund.amountPaise),
                ref: v.payment?.providerPaymentId ?? v.code,
              })
            : fill(t.cancelledNoRefund, x),
      }),
      { email: true, templateName: "maxcinema_booking_update" },
    );
  });
  const settled = await paidBookingIds(
    and(
      inArray(schema.bookings.status, ["refunded"]),
      gt(schema.bookings.cancelledAt, since),
      sql`exists (select 1 from refunds r where r.booking_id = ${schema.bookings.id} and r.status = 'processed' and r.updated_at > r.created_at + interval '10 minutes')`,
      NOT_SENT("refunded:"),
    ),
  );
  const b = await eachView(settled, async (v) => {
    const r = await db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, v.id) });
    return bookingMessage(
      v,
      "refunded",
      `refunded:${v.id}`,
      (t, x) => ({
        title: t.refundedTitle,
        body: fill(t.refunded, {
          ...x,
          amount: formatINR(r?.amountPaise ?? 0),
          ref: r?.providerRefundId ?? v.code,
        }),
      }),
      { email: true, templateName: "maxcinema_booking_update" },
    );
  });
  return a + b;
}

/**
 * A show moved (time or screen) or was cancelled. Called by the POS webhook and by admin edits;
 * each distinct change messages each booking once.
 */
export async function alertShowChange(showId: string) {
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show) return 0;
  const ids = await paidBookingIds(
    and(
      eq(schema.bookings.showId, showId),
      inArray(schema.bookings.status, ["paid", "cancelled", "refunded"]),
    ),
  );
  const stamp = `${show.status}:${show.startsAt.toISOString()}:${show.screenId}`;
  return eachView(ids, (v) => {
    if (show.status !== "cancelled" && v.status !== "paid") return Promise.resolve(null);
    return bookingMessage(
      v,
      "show_change",
      `show-change:${v.id}:${stamp}`,
      (t, x) =>
        show.status === "cancelled"
          ? { title: t.changedTitle, body: fill(t.showCancelled, x) }
          : { title: t.changedTitle, body: fill(t.changed, x) },
      { email: true, templateName: "maxcinema_booking_update" },
    );
  });
}

/* ---------- Marketing (consent only) ---------- */

const consented = (purpose: string) =>
  sql`exists (select 1 from customer_profiles p where p.phone = ${schema.bookings.contactPhone} and (p.consents ->> ${purpose})::boolean is true)`;

/** "Your seats are still free": payment never finished, seats still open, customer opted in. */
export async function sweepRecovery(now = new Date()) {
  const rows = await db
    .select({
      id: schema.bookings.id,
      phone: schema.bookings.contactPhone,
      showId: schema.bookings.showId,
    })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(
      and(
        eq(schema.bookings.status, "expired"),
        gt(schema.bookings.createdAt, new Date(now.getTime() - 24 * 3600_000)),
        lt(schema.bookings.createdAt, new Date(now.getTime() - 15 * 60_000)),
        gt(schema.shows.startsAt, new Date(now.getTime() + 3600_000)),
        eq(schema.shows.status, "scheduled"),
        consented("recovery"),
        sql`not exists (select 1 from bookings o where o.show_id = ${schema.bookings.showId} and o.contact_phone = ${schema.bookings.contactPhone} and o.status in ('pending','paid','checked_in'))`,
        sql`not exists (select 1 from notifications n where n.key = 'recovery:' || ${schema.bookings.showId}::text || ':' || ${schema.bookings.contactPhone})`,
      ),
    )
    .limit(200);
  let n = 0;
  for (const r of rows) {
    const v = await getBookingView(r.id);
    if (!v) continue;
    const taken = await db
      .select({ id: schema.bookingSeats.seatId })
      .from(schema.bookingSeats)
      .where(
        and(
          eq(schema.bookingSeats.showId, r.showId),
          inArray(
            schema.bookingSeats.seatId,
            v.breakdown.seats.map((s) => s.seatId),
          ),
          sql`${schema.bookingSeats.releasedAt} is null`,
        ),
      );
    if (taken.length) continue;
    if (
      await bookingMessage(
        v,
        "recovery",
        `recovery:${r.showId}:${r.phone}`,
        (t, x) => ({ title: t.recoveryTitle, body: fill(t.recovery, x) }),
        { button: "book", templateName: "maxcinema_seats_waiting" },
      )
    )
      n++;
  }
  return n;
}

/** Offer and release campaigns go only to customers who ticked "offers". */
export async function sendCampaign(c: {
  id: string;
  title: Record<"en" | "hi" | "gu", string>;
  body: Record<"en" | "hi" | "gu", string>;
  url: string;
}) {
  const people = await db
    .select({ phone: schema.customerProfiles.phone, language: schema.customerProfiles.language })
    .from(schema.customerProfiles)
    .where(sql`(${schema.customerProfiles.consents} ->> 'offers')::boolean is true`);
  let n = 0;
  for (const p of people) {
    const l = p.language;
    const url = c.url.startsWith("/") ? `${appUrl()}/${l}${c.url}` : c.url;
    const sent = await notify({
      key: `campaign:${c.id}:${p.phone}`,
      kind: "campaign",
      language: l,
      phone: p.phone,
      wa: [cta({ header: c.title[l], body: c.body[l], text: notifyCopy(l).seeShows, url })],
      template: template(
        "maxcinema_offer",
        l,
        [c.title[l], c.body[l]],
        url.replace(`${appUrl()}/`, ""),
      ),
      push: { title: c.title[l], body: c.body[l], url },
    });
    if (sent) n++;
  }
  return { audience: people.length, sent: n };
}

/** Post-show poll on WhatsApp, 20 minutes to 3 hours after the end. */
export async function sweepRatings(now = new Date()) {
  const ids = await paidBookingIds(
    and(
      inArray(schema.bookings.status, ["paid", "checked_in"]),
      lt(schema.shows.endsAt, new Date(now.getTime() - 20 * 60_000)),
      gt(schema.shows.endsAt, new Date(now.getTime() - 3 * 3600_000)),
      sql`${schema.bookings.contactPhone} is not null`,
      NOT_SENT("rating:"),
    ),
  );
  return eachView(ids, (v) => {
    const l = localeFor(v.language as never);
    const t = notifyCopy(l);
    const id = (s: number) => `a:rate:${JSON.stringify({ b: v.id, s })}`;
    return notify({
      key: `rating:${v.id}`,
      kind: "rating",
      language: l,
      phone: v.contact.phone,
      wa: [
        buttons({
          body: fill(t.ratingAsk, vars(v, l)),
          buttons: [
            { id: id(5), title: t.ratingGood },
            { id: id(3), title: t.ratingOkay },
            { id: id(1), title: t.ratingBad },
          ],
        }),
      ],
    });
  });
}
