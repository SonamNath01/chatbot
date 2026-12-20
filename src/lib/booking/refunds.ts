import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { publish } from "@/lib/realtime/bus";
import { getCancellationPolicy } from "@/lib/settings";
import type { CancellationQuote } from "@/lib/types";
import { quoteCancellation } from "./cancellation";
import { BookingError } from "./errors";
import { BOOKING, move } from "@/lib/states";
import { refundPayment } from "./gateway";

/** Seats still on a paid booking, or null when none were ever issued (pending, expired). */
export async function activeSeatIds(bookingId: string, tx: Pick<typeof db, "select"> = db) {
  const rows = await tx
    .select({ seatId: schema.bookingSeats.seatId, releasedAt: schema.bookingSeats.releasedAt })
    .from(schema.bookingSeats)
    .where(eq(schema.bookingSeats.bookingId, bookingId));
  return rows.length ? rows.filter((r) => !r.releasedAt).map((r) => r.seatId) : null;
}

/** Money already returned through partial cancellations and cheaper changes. */
export async function refundedSoFar(bookingId: string, tx: Pick<typeof db, "select"> = db) {
  const [r] = await tx
    .select({ n: sql<number>`coalesce(sum(${schema.bookingChanges.refundPaise}), 0)::int` })
    .from(schema.bookingChanges)
    .where(eq(schema.bookingChanges.bookingId, bookingId));
  return r?.n ?? 0;
}

export async function quoteBookingCancellation(
  bookingId: string,
  now = new Date(),
  seatIds?: string[],
  q: Pick<typeof db, "select" | "query"> = db,
): Promise<CancellationQuote> {
  const b = await q.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!b) throw new BookingError("BOOKING_NOT_FOUND", "We couldn't find that booking.");
  const [show, policy, active, refunded] = await Promise.all([
    q.query.shows.findFirst({ where: eq(schema.shows.id, b.showId) }),
    getCancellationPolicy(),
    activeSeatIds(b.id, q),
    refundedSoFar(b.id, q),
  ]);
  return quoteCancellation({
    policy,
    status: b.status,
    showStartsAt: show!.startsAt,
    now,
    breakdown: b.breakdown,
    paidPaise: b.totalPaise,
    activeSeatIds: active ?? undefined,
    seatIds,
    refundedPaise: refunded,
  });
}

/**
 * Refunds through whatever took the money: the gateway payment, each split share in turn,
 * or the box office for cash. Returns null when nothing was captured.
 */
export async function gatewayRefund(
  bookingId: string,
  amountPaise: number,
  notes: Record<string, string>,
) {
  const [pay] = await db
    .select()
    .from(schema.payments)
    .where(and(eq(schema.payments.bookingId, bookingId), eq(schema.payments.status, "captured")))
    .orderBy(desc(schema.payments.createdAt))
    .limit(1);
  const pid = pay?.providerPaymentId;
  if (!pid || amountPaise <= 0) return null;
  if (pid.startsWith("cash_"))
    return { id: `counter_${randomBytes(6).toString("hex")}`, status: "processing" as const };
  if (!pid.startsWith("split_")) return refundPayment(pid, amountPaise, notes);
  const shares = await db
    .select()
    .from(schema.bookingOrders)
    .where(
      and(
        eq(schema.bookingOrders.bookingId, bookingId),
        eq(schema.bookingOrders.kind, "share"),
        eq(schema.bookingOrders.status, "paid"),
      ),
    )
    .orderBy(asc(schema.bookingOrders.createdAt));
  let left = amountPaise;
  const done: { id: string; status: "processed" | "processing" }[] = [];
  for (const share of shares) {
    const already = Number(share.payload.refundedPaise ?? 0);
    const take = Math.min(left, share.amountPaise - already);
    if (take <= 0 || !share.providerPaymentId) continue;
    done.push(await refundPayment(share.providerPaymentId, take, notes));
    await db
      .update(schema.bookingOrders)
      .set({ payload: { ...share.payload, refundedPaise: already + take } })
      .where(eq(schema.bookingOrders.id, share.id));
    left -= take;
    if (!left) break;
  }
  if (!done.length) return null;
  return {
    id: done.map((d) => d.id).join(","),
    status: done.every((d) => d.status === "processed")
      ? ("processed" as const)
      : ("processing" as const),
  };
}

/**
 * Cancels a paid booking, frees its seats and refunds through the gateway.
 * `override` lets staff refund outside the policy (audit-logged by the caller). `toWallet` keeps the
 * policy but sends nothing to the gateway: the caller credits the quoted refund to the wallet.
 */
export async function cancelBooking(args: {
  bookingId: string;
  initiatedBy: string;
  reason: string;
  override?: { refundPaise: number };
  toWallet?: boolean;
}) {
  const result = await db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.id, args.bookingId))
      .for("update");
    const quote = await quoteBookingCancellation(args.bookingId, new Date(), undefined, tx);
    if (!args.override && !quote.allowed)
      throw new BookingError("CANCEL_NOT_ALLOWED", cancelMessage(quote), { quote });
    if (!b || (b.status !== "paid" && !(args.override && b.status === "checked_in")))
      throw new BookingError("INVALID_STATE", "This booking can't be cancelled.");
    const [payment] = await tx
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.bookingId, b.id), eq(schema.payments.status, "captured")))
      .orderBy(desc(schema.payments.createdAt))
      .limit(1);
    const left = b.totalPaise - (await refundedSoFar(b.id, tx));
    const refundPaise = Math.min(
      left,
      args.toWallet ? 0 : (args.override?.refundPaise ?? quote.refundPaise),
    );
    const percent = args.override
      ? left > 0
        ? Math.round((refundPaise * 100) / left)
        : 100
      : quote.percent;
    await move(tx, schema.bookings, BOOKING, eq(schema.bookings.id, b.id), "cancelled", {
      cancelledAt: new Date(),
    });
    const released = await tx
      .update(schema.bookingSeats)
      .set({ releasedAt: new Date() })
      .where(and(eq(schema.bookingSeats.bookingId, b.id), isNull(schema.bookingSeats.releasedAt)))
      .returning({ seatId: schema.bookingSeats.seatId, label: schema.bookingSeats.label });
    const [refund] =
      payment && refundPaise > 0
        ? await tx
            .insert(schema.refunds)
            .values({
              bookingId: b.id,
              paymentId: payment.id,
              amountPaise: refundPaise,
              percent,
              reason: args.reason,
              initiatedBy: args.initiatedBy,
              status: "requested",
              timeline: [{ at: new Date().toISOString(), status: "requested", note: args.reason }],
            })
            .returning()
        : [];
    await tx.execute(sql`
      insert into account_ledger (kind, phone_key, ref, delta, reason, booking_id, key)
      select * from (
        select kind, phone_key, ref,
          case when kind = 'pass' then -delta else round(-delta * ${percent} / 100.0)::int end as delta,
          'restore' as reason, booking_id, 'restore:' || id as key
        from account_ledger where booking_id = ${b.id} and reason = 'redeem'
      ) x where x.delta > 0
      on conflict (key) do nothing`);
    await tx.insert(schema.analyticsEvents).values({
      name: "booking_cancelled",
      channel: b.channel,
      showId: b.showId,
      props: { bookingId: b.id, refundPaise },
    });
    return { booking: b, payment, refund, released, quote };
  });

  publish(`show:${result.booking.showId}`, {
    type: "seats",
    showId: result.booking.showId,
    changes: result.released.map((r) => ({
      seatId: r.seatId,
      label: r.label,
      state: "available" as const,
    })),
  }).catch(() => {});

  if (result.refund && result.payment?.providerPaymentId) {
    try {
      const r = await gatewayRefund(result.booking.id, result.refund.amountPaise, {
        bookingId: result.booking.id,
      });
      if (!r) throw new Error("No captured payment to refund");
      const now = new Date().toISOString();
      await db
        .update(schema.refunds)
        .set({
          providerRefundId: r.id,
          status: r.status,
          timeline: [
            ...result.refund.timeline,
            { at: now, status: "processing" },
            ...(r.status === "processed" ? [{ at: now, status: "processed" }] : []),
          ],
        })
        .where(eq(schema.refunds.id, result.refund.id));
      if (r.status === "processed") await markRefunded(result.booking.id);
    } catch (e) {
      await db
        .update(schema.refunds)
        .set({
          status: "failed",
          timeline: [
            ...result.refund.timeline,
            {
              at: new Date().toISOString(),
              status: "failed",
              note: e instanceof Error ? e.message.slice(0, 200) : "gateway error",
            },
          ],
        })
        .where(eq(schema.refunds.id, result.refund.id));
    }
  }
  return {
    bookingId: result.booking.id,
    refundPaise: result.refund?.amountPaise ?? 0,
    quote: result.quote,
  };
}

export async function markRefunded(bookingId: string) {
  await move(db, schema.bookings, BOOKING, eq(schema.bookings.id, bookingId), "refunded");
}

export async function applyRefundWebhook(providerRefundId: string, status: "processed" | "failed") {
  const r = await db.query.refunds.findFirst({
    where: eq(schema.refunds.providerRefundId, providerRefundId),
  });
  if (!r || r.status === status) return;
  await db
    .update(schema.refunds)
    .set({ status, timeline: [...r.timeline, { at: new Date().toISOString(), status }] })
    .where(eq(schema.refunds.id, r.id));
  if (status === "processed") await markRefunded(r.bookingId);
}

/** Refunds a capture that has nothing left to pay for (a second payment on a paid or voided order). Once per payment id. */
export async function refundStrayCapture(c: {
  providerPaymentId: string;
  providerOrderId: string;
  source: "booking" | "order" | "account_order";
  amountPaise: number;
}) {
  if (/^(cash_|split_)/.test(c.providerPaymentId) || c.amountPaise <= 0) return;
  const [row] = await db.insert(schema.strayCaptures).values(c).onConflictDoNothing().returning();
  if (row) await retryStrayRefund(row);
}

export async function retryStrayRefund(row: typeof schema.strayCaptures.$inferSelect) {
  const r = await refundPayment(row.providerPaymentId, row.amountPaise, {
    reason: "duplicate_capture",
    orderId: row.providerOrderId,
  }).catch(() => null);
  await db
    .update(schema.strayCaptures)
    .set({
      providerRefundId: r?.id ?? null,
      status: r?.status ?? "failed",
      attempts: row.attempts + 1,
    })
    .where(eq(schema.strayCaptures.id, row.id));
}

export function cancelMessage(q: CancellationQuote) {
  switch (q.reason) {
    case "too_late":
      return "Cancellations close 1 hour before the show.";
    case "show_started":
      return "This show has already started.";
    case "already_cancelled":
      return "This booking is already cancelled.";
    case "not_paid":
      return "Only paid bookings can be cancelled.";
    default:
      return "This booking can't be cancelled.";
  }
}
