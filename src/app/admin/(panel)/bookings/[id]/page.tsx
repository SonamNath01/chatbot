import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { BookingActions } from "@/components/admin/booking-actions";
import { CounterSettle } from "@/components/admin/counter-settle";
import { TicketStub } from "@/components/ticket";
import { BOOKING_LABEL, BOOKING_TONE, Badge, Denied, Panel, Skeleton } from "@/components/admin/ui";
import { LANG_LABEL, rupees, when } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { getBookingView } from "@/lib/booking/lookup";
import { quoteBookingCancellation } from "@/lib/booking/refunds";
import { ticketQrDataUrl } from "@/lib/booking/tickets";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Booking" };

const ACTION_LABEL: Record<string, string> = {
  "booking.cancel": "Cancelled at the desk",
  "booking.refund_override": "Manual refund",
  "booking.resend": "Ticket resent",
  "booking.checkin": "Admitted",
  "refund.retry": "Refund retried",
  "refund.cash": "Cash refund handed back",
};
const CHANNEL: Record<string, string> = {
  web: "Website",
  whatsapp: "WhatsApp",
  box_office: "Box office counter",
  admin: "Admin",
};

export default function BookingPage(props: PageProps<"/admin/bookings/[id]">) {
  return (
    <>
      <Link
        href="/admin/bookings"
        className="micro text-ink-3 hover:text-ink inline-flex min-h-8 items-center gap-2 transition-colors"
      >
        <svg width="14" height="8" viewBox="0 0 14 8" aria-hidden>
          <path d="M4 1L1 4l3 3M1 4h13" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        All bookings
      </Link>
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={props.params} />
      </Suspense>
    </>
  );
}

async function Detail({ params }: { params: PageProps<"/admin/bookings/[id]">["params"] }) {
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="bookings" />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const view = await getBookingView(id);
  if (!view) notFound();
  if (
    (staff.role === "manager" || staff.role === "box_office") &&
    staff.cinemaId &&
    staff.cinemaId !== view.cinema.id
  )
    return <Denied what="bookings from another cinema" />;

  const live = view.status === "paid" || view.status === "checked_in";
  const [row, history, qr, quote] = await Promise.all([
    db.query.bookings.findFirst({
      where: eq(schema.bookings.id, id),
      columns: { conversationId: true },
    }),
    db
      .select({ a: schema.auditLog, name: schema.staff.displayName })
      .from(schema.auditLog)
      .leftJoin(schema.staff, eq(schema.staff.userId, schema.auditLog.actorId))
      .where(eq(schema.auditLog.entityId, id))
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(20),
    live ? ticketQrDataUrl(view.id, view.code) : null,
    view.status === "paid" ? quoteBookingCancellation(view.id) : null,
  ]);

  const byLabel = (x: { label: string }, y: { label: string }) =>
    x.label.localeCompare(y.label, "en", { numeric: true });
  const b = { ...view.breakdown, seats: [...view.breakdown.seats].sort(byLabel) };
  const events = [
    { at: view.createdAt, label: "Seats held, order created" },
    view.paidAt && {
      at: view.paidAt,
      label: `Paid ${rupees(view.totalPaise)}${view.payment?.method ? ` by ${view.payment.method}` : ""}`,
    },
    view.checkedInAt && { at: view.checkedInAt, label: "Admitted at the door" },
    view.cancelledAt && { at: view.cancelledAt, label: "Cancelled" },
    ...(view.refund?.timeline ?? []).map((t) => ({
      at: t.at,
      label: `Refund ${t.status}${t.note ? `: ${t.note}` : ""}`,
    })),
    ...history.map((h) => ({
      at: h.a.createdAt.toISOString(),
      label: `${ACTION_LABEL[h.a.action] ?? h.a.action} by ${h.name ?? h.a.actorRole ?? "system"}`,
    })),
  ]
    .filter((e): e is { at: string; label: string } => !!e)
    .sort((x, y) => y.at.localeCompare(x.at));

  return (
    <div className="mt-4 flex flex-col gap-8">
      <header className="border-rule flex flex-col gap-4 border-b pb-6 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="micro text-ink-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Booking</span>
            <span className="text-ink">{view.code}</span>
            <span>{view.serial}</span>
          </p>
          <h1 className="font-display mt-2 text-[2.5rem] leading-none tracking-[-0.01em] md:text-[3.25rem]">
            {view.film.title}
          </h1>
          <p className="text-ink-2 mt-3 text-[15px]">
            {view.cinema.name} · {view.show.screenName} ·{" "}
            <span className="font-mono tabular-nums">{when(view.show.startsAt)}</span>
          </p>
        </div>
        <Badge
          tone={BOOKING_TONE[view.status] ?? "neutral"}
          className="h-8 self-start px-3 text-[12px] md:self-end"
        >
          {BOOKING_LABEL[view.status] ?? view.status}
        </Badge>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-8">
          <TicketStub
            className="order-1"
            title={view.film.title}
            cinema={`${view.cinema.name}, ${view.cinema.city}`}
            screen={view.show.screenName}
            startsAt={view.show.startsAt}
            format={view.show.format}
            language={view.show.language}
            seats={b.seats.map((s) => s.label)}
            code={view.code}
            serial={view.serial}
            totalPaise={view.totalPaise}
            qrDataUrl={qr}
            status={view.status}
            refundPaise={view.refund?.amountPaise ?? null}
          />

          <Panel
            className="order-3"
            title="What they paid for"
            meta={`${view.seats.length} ${view.seats.length === 1 ? "seat" : "seats"}`}
            bodyClassName="p-0!"
          >
            <dl className="divide-rule divide-y text-[14px] [&_dd]:font-mono [&_dd]:tabular-nums [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-4 [&>div]:px-4 [&>div]:py-2.5">
              {b.seats.map((s) => (
                <div key={s.seatId}>
                  <dt>
                    <span className="font-mono">{s.label}</span>{" "}
                    <span className="text-ink-3 capitalize">{s.category}</span>
                  </dt>
                  <dd>{rupees(s.pricePaise)}</dd>
                </div>
              ))}
              {b.fnb.map((l) => (
                <div key={l.label}>
                  <dt>
                    {l.label} <span className="text-ink-3 font-mono">× {l.qty}</span>
                  </dt>
                  <dd>{rupees(l.totalPaise)}</dd>
                </div>
              ))}
              {b.discountPaise > 0 && (
                <div>
                  <dt>
                    Offer <span className="font-mono">{b.offer?.code}</span>
                  </dt>
                  <dd className="text-go">−{rupees(b.discountPaise)}</dd>
                </div>
              )}
              <div>
                <dt className="text-ink-2">Convenience fee + GST</dt>
                <dd>{rupees(b.convenienceFeePaise + b.convenienceGstPaise)}</dd>
              </div>
              <div className="bg-paper-2">
                <dt className="font-medium">Total paid</dt>
                <dd className="text-[16px] font-medium">{rupees(view.totalPaise)}</dd>
              </div>
              {view.refund && (
                <div>
                  <dt>
                    Refund{" "}
                    <span className="text-ink-3">
                      ({view.refund.percent}%, {view.refund.status})
                    </span>
                  </dt>
                  <dd className="text-exit-ink">−{rupees(view.refund.amountPaise)}</dd>
                </div>
              )}
            </dl>
          </Panel>

          <Panel className="order-4" title="Timeline" meta="Newest first">
            <ol className="border-rule relative flex flex-col gap-4 border-l pl-5">
              {events.map((e, i) => (
                <li key={i} className="relative">
                  <span
                    aria-hidden
                    className={
                      i === 0
                        ? "bg-ink absolute top-1.5 -left-[24px] size-[7px] rounded-full"
                        : "border-ink-3 bg-paper absolute top-1.5 -left-[24px] size-[7px] rounded-full border"
                    }
                  />
                  <p className="text-[14px] first-letter:uppercase">{e.label}</p>
                  <p className="text-ink-3 mt-0.5 font-mono text-[12px] tabular-nums">
                    {when(e.at)}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <aside className="order-2 flex flex-col gap-6">
          {view.status === "pending" &&
            view.payment?.provider === "counter" &&
            can(staff.role, "bookings.manage") && (
              <CounterSettle bookingId={view.id} totalPaise={view.totalPaise} />
            )}
          <BookingActions
            bookingId={view.id}
            code={view.code}
            status={view.status}
            totalPaise={view.totalPaise}
            hasEmail={!!view.contact.email}
            hasPhone={!!view.contact.phone}
            quote={quote}
            refundLocked={!!view.refund}
            canManage={can(staff.role, "bookings.manage")}
            canOverride={can(staff.role, "bookings.refund_override")}
            refundTodo={
              view.refund?.status === "failed"
                ? "retry"
                : view.refund?.status === "processing" &&
                    view.refund.reference?.startsWith("counter_")
                  ? "cash"
                  : null
            }
          />

          <Panel title="Customer">
            <dl className="[&_dt]:micro [&_dt]:text-ink-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[14px] [&_dt]:pt-0.5">
              <dt>Name</dt>
              <dd className="truncate">{view.contact.name ?? "Guest"}</dd>
              <dt>Phone</dt>
              <dd className="font-mono">
                {view.contact.phone ? (
                  <a
                    href={`tel:${view.contact.phone}`}
                    className="decoration-rule-strong hover:decoration-ink underline underline-offset-4"
                  >
                    {view.contact.phone}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
              <dt>Email</dt>
              <dd className="truncate">
                {view.contact.email ? (
                  <a
                    href={`mailto:${view.contact.email}`}
                    className="decoration-rule-strong hover:decoration-ink underline underline-offset-4"
                  >
                    {view.contact.email}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
              <dt>Via</dt>
              <dd>
                {CHANNEL[view.channel] ?? view.channel}
                {row?.conversationId ? " (assistant)" : ""}
              </dd>
              <dt>Language</dt>
              <dd>{LANG_LABEL[view.language] ?? view.language}</dd>
            </dl>
            {row?.conversationId && can(staff.role, "inbox") && (
              <Link
                href={`/admin/inbox?c=${row.conversationId}`}
                className="decoration-rule-strong hover:decoration-ink mt-4 inline-flex min-h-9 items-center gap-2 text-[14px] font-medium underline underline-offset-4"
              >
                Open the chat that booked this
              </Link>
            )}
          </Panel>

          <Panel title="Payment">
            {view.payment ? (
              <dl className="[&_dt]:micro [&_dt]:text-ink-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[14px] [&_dd]:truncate [&_dd]:font-mono [&_dd]:text-[13px] [&_dt]:pt-0.5">
                <dt>Status</dt>
                <dd>{view.payment.status}</dd>
                <dt>Gateway</dt>
                <dd>{view.payment.provider}</dd>
                <dt>Order</dt>
                <dd title={view.payment.orderId}>{view.payment.orderId}</dd>
                <dt>Payment</dt>
                <dd title={view.payment.providerPaymentId ?? undefined}>
                  {view.payment.providerPaymentId ?? "—"}
                </dd>
              </dl>
            ) : (
              <p className="text-ink-3 text-[14px]">No payment was started.</p>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mt-4" aria-busy="true" aria-label="Loading booking">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-4 h-12 w-96 max-w-full" />
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
