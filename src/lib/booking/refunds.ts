import "server-only";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { publish } from "@/lib/realtime/bus";
import { getCancellationPolicy } from "@/lib/settings";
import type { CancellationQuote } from "@/lib/types";
import { quoteCancellation } from "./cancellation";
import { BookingError } from "./errors";
import { refundPayment } from "./gateway";

export async function quoteBookingCancellation(
  bookingId: string,
  now = new Date(),
): Promise<CancellationQuote> {
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!b) throw new BookingError("BOOKING_NOT_FOUND", "We couldn't find that booking.");
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, b.showId) });
  const policy = await getCancellationPolicy();
  return quoteCancellation({
    policy,
    status: b.status,
    showStartsAt: show!.startsAt,
    now,
    breakdown: b.breakdown,
    paidPaise: b.totalPaise,
  });
}

/**
 * Cancels a paid booking, frees its seats and refunds through the gateway.
 * `override` lets staff refund outside the policy (audit-logged by the caller).
 */
export async function cancelBooking(args: {
  bookingId: string;
  initiatedBy: string;
  reason: string;
  override?: { refundPaise: number };
}) {
  const quote = await quoteBookingCancellation(args.bookingId);
  if (!args.override && !quote.allowed)
    throw new BookingError("CANCEL_NOT_ALLOWED", cancelMessage(quote), { quote });

  const result = await db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.id, args.bookingId))
      .for("update");
    if (!b || (b.status !== "paid" && !(args.override && b.status === "checked_in")))
      throw new BookingError("INVALID_STATE", "This booking can't be cancelled.");
    const [payment] = await tx
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.bookingId, b.id), eq(schema.payments.status, "captured")))
      .orderBy(desc(schema.payments.createdAt))
      .limit(1);
    const refundPaise = Math.min(b.totalPaise, args.override?.refundPaise ?? quote.refundPaise);
    await tx
      .update(schema.bookings)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(schema.bookings.id, b.id));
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
              percent: quote.percent,
              reason: args.reason,
              initiatedBy: args.initiatedBy,
              status: "requested",
              timeline: [{ at: new Date().toISOString(), status: "requested", note: args.reason }],
            })
            .returning()
        : [];
    await tx
      .insert(schema.analyticsEvents)
      .values({
        name: "booking_cancelled",
        channel: b.channel,
        showId: b.showId,
        props: { bookingId: b.id, refundPaise },
      });
    return { booking: b, payment, refund, released };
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
      const r = await refundPayment(result.payment.providerPaymentId, result.refund.amountPaise, {
        bookingId: result.booking.id,
      });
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
  return { bookingId: result.booking.id, refundPaise: result.refund?.amountPaise ?? 0, quote };
}

export async function markRefunded(bookingId: string) {
  await db
    .update(schema.bookings)
    .set({ status: "refunded" })
    .where(
      and(
        eq(schema.bookings.id, bookingId),
        inArray(schema.bookings.status, ["cancelled", "failed"]),
      ),
    );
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
