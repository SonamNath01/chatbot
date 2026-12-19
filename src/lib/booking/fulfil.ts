import "server-only";
import { and, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { errorMessage } from "@/lib/http";
import { publish } from "@/lib/realtime/bus";
import { afterBookingPaid } from "@/lib/notify";
import { isUniqueViolation } from "./holds";
import { fulfilExtraOrder, markExtraOrderFailed } from "./orders";
import { gatewayRefund } from "./refunds";
import { normalisePhone } from "./checkout";

export type FulfilResult =
  | { status: "fulfilled"; bookingId: string; already: boolean }
  | { status: "seat_lost"; bookingId: string; refunded: boolean }
  | { status: "unknown_order" };

/**
 * Applies a captured payment to its booking exactly once.
 * Safe to call concurrently from the checkout callback, the webhook and payment-link redirects:
 * the payment row is locked, and the booking moves pending→paid in a single conditional update.
 */
export async function fulfilPayment(args: {
  orderId: string;
  providerPaymentId: string;
  method?: string | null;
  raw?: unknown;
}): Promise<FulfilResult> {
  const extra = await fulfilExtraOrder(args);
  if (extra) return extra;
  const outcome = await db
    .transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.providerOrderId, args.orderId))
        .for("update");
      if (!payment) return { status: "unknown_order" as const };
      const [booking] = await tx
        .select()
        .from(schema.bookings)
        .where(eq(schema.bookings.id, payment.bookingId))
        .for("update");

      if (
        payment.status === "captured" ||
        booking.status === "paid" ||
        booking.status === "checked_in"
      )
        return { status: "fulfilled" as const, bookingId: booking.id, already: true };

      await tx
        .update(schema.payments)
        .set({
          status: "captured",
          providerPaymentId: args.providerPaymentId,
          method: args.method ?? null,
          raw: (args.raw ?? null) as never,
          attempts: sql`${schema.payments.attempts} + 1`,
        })
        .where(eq(schema.payments.id, payment.id));

      const seats = booking.breakdown.seats;
      const seatIds = seats.map((s) => s.seatId);
      await tx
        .delete(schema.seatHolds)
        .where(
          and(
            eq(schema.seatHolds.showId, booking.showId),
            inArray(schema.seatHolds.seatId, seatIds),
            or(
              eq(schema.seatHolds.sessionId, booking.sessionId),
              lt(schema.seatHolds.expiresAt, new Date()),
            ),
          ),
        );
      const othersHolding = await tx
        .select({ seatId: schema.seatHolds.seatId })
        .from(schema.seatHolds)
        .where(
          and(
            eq(schema.seatHolds.showId, booking.showId),
            inArray(schema.seatHolds.seatId, seatIds),
            ne(schema.seatHolds.sessionId, booking.sessionId),
            gt(schema.seatHolds.expiresAt, new Date()),
          ),
        );
      const alreadyBooked = await tx
        .select({ seatId: schema.bookingSeats.seatId })
        .from(schema.bookingSeats)
        .where(
          and(
            eq(schema.bookingSeats.showId, booking.showId),
            inArray(schema.bookingSeats.seatId, seatIds),
            isNull(schema.bookingSeats.releasedAt),
          ),
        );
      if (othersHolding.length || alreadyBooked.length) {
        await tx
          .update(schema.bookings)
          .set({ status: "failed" })
          .where(eq(schema.bookings.id, booking.id));
        return {
          status: "seat_lost" as const,
          bookingId: booking.id,
          paymentRowId: payment.id,
          amount: payment.amountPaise,
        };
      }

      await tx.insert(schema.bookingSeats).values(
        seats.map((s) => ({
          bookingId: booking.id,
          showId: booking.showId,
          seatId: s.seatId,
          label: s.label,
          category: s.category,
          pricePaise: s.pricePaise,
        })),
      );
      await tx
        .update(schema.bookings)
        .set({ status: "paid", paidAt: new Date(), expiresAt: null })
        .where(eq(schema.bookings.id, booking.id));

      if (booking.offerCode) {
        const offer = await tx.query.offers.findFirst({
          where: eq(schema.offers.code, booking.offerCode),
        });
        if (offer) {
          await tx
            .insert(schema.offerRedemptions)
            .values({
              offerId: offer.id,
              bookingId: booking.id,
              contact: normalisePhone(booking.contactPhone) ?? booking.contactEmail ?? "unknown",
              discountPaise: booking.breakdown.discountPaise,
            })
            .onConflictDoNothing();
          await tx
            .update(schema.offers)
            .set({ usedCount: sql`${schema.offers.usedCount} + 1` })
            .where(eq(schema.offers.id, offer.id));
        }
      }
      await tx.insert(schema.analyticsEvents).values({
        name: "booking_paid",
        sessionId: booking.sessionId,
        channel: booking.channel,
        showId: booking.showId,
        props: { bookingId: booking.id, totalPaise: booking.totalPaise },
      });
      return {
        status: "fulfilled" as const,
        bookingId: booking.id,
        already: false,
        showId: booking.showId,
        seats,
      };
    })
    .catch(async (e) => {
      if (isUniqueViolation(e)) {
        const [p] = await db
          .select()
          .from(schema.payments)
          .where(eq(schema.payments.providerOrderId, args.orderId));
        if (!p) throw e;
        await db
          .update(schema.payments)
          .set({ status: "captured", providerPaymentId: args.providerPaymentId })
          .where(and(eq(schema.payments.id, p.id), ne(schema.payments.status, "captured")));
        const [b] = await db
          .select()
          .from(schema.bookings)
          .where(eq(schema.bookings.id, p.bookingId));
        if (b.status === "paid")
          return { status: "fulfilled" as const, bookingId: b.id, already: true };
        await db
          .update(schema.bookings)
          .set({ status: "failed" })
          .where(eq(schema.bookings.id, b.id));
        return {
          status: "seat_lost" as const,
          bookingId: b.id,
          paymentRowId: p.id,
          amount: p.amountPaise,
        };
      }
      throw e;
    });

  if (outcome.status === "seat_lost") {
    const refund = await gatewayRefund(outcome.bookingId, outcome.amount, {
      reason: "seat_lost",
    }).catch(() => null);
    await db
      .insert(schema.refunds)
      .values({
        bookingId: outcome.bookingId,
        paymentId: outcome.paymentRowId,
        providerRefundId: refund?.id ?? null,
        amountPaise: outcome.amount,
        percent: 100,
        reason: "Seats were no longer available when payment completed",
        status: refund ? (refund.status === "processed" ? "processed" : "processing") : "failed",
        initiatedBy: "system",
        timeline: [{ at: new Date().toISOString(), status: refund ? "initiated" : "failed" }],
      })
      .onConflictDoNothing();
    return { status: "seat_lost", bookingId: outcome.bookingId, refunded: !!refund };
  }

  if (outcome.status === "fulfilled" && !outcome.already && "seats" in outcome) {
    publish(`show:${outcome.showId}`, {
      type: "seats",
      showId: outcome.showId!,
      changes: outcome.seats!.map((s) => ({
        seatId: s.seatId,
        label: s.label,
        state: "booked" as const,
      })),
    }).catch(() => {});
    afterBookingPaid(outcome.bookingId).catch((e) =>
      console.error("[notify] failed", errorMessage(e)),
    );
  }
  if (outcome.status === "fulfilled")
    return { status: "fulfilled", bookingId: outcome.bookingId, already: outcome.already };
  return outcome;
}

export async function markPaymentFailed(orderId: string, reason: string) {
  if (await markExtraOrderFailed(orderId)) return null;
  const [p] = await db
    .update(schema.payments)
    .set({
      status: "failed",
      failureReason: reason.slice(0, 500),
      attempts: sql`${schema.payments.attempts} + 1`,
    })
    .where(
      and(eq(schema.payments.providerOrderId, orderId), ne(schema.payments.status, "captured")),
    )
    .returning();
  return p ?? null;
}

/** Marks stale pending bookings as expired. */
export async function expireStaleBookings() {
  const rows = await db
    .update(schema.bookings)
    .set({ status: "expired" })
    .where(and(eq(schema.bookings.status, "pending"), lt(schema.bookings.expiresAt, new Date())))
    .returning({ id: schema.bookings.id });
  return rows.length;
}
