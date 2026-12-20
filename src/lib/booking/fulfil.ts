import "server-only";
import { and, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { logError } from "@/lib/http";
import { publish } from "@/lib/realtime/bus";
import { afterBookingPaid } from "@/lib/notify";
import { isUniqueViolation } from "./holds";
import { fulfilExtraOrder, markExtraOrderFailed } from "./orders";
import { BOOKING, canMove, move, PAYMENT } from "@/lib/states";
import { gatewayRefund, refundStrayCapture } from "./refunds";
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

      const [show] = await tx
        .select({ status: schema.shows.status })
        .from(schema.shows)
        .where(eq(schema.shows.id, booking.showId))
        .for("share");

      if (payment.status === "captured") {
        const stray = payment.providerPaymentId !== args.providerPaymentId;
        return {
          status: "fulfilled" as const,
          bookingId: booking.id,
          already: true,
          stray: stray ? { orderId: payment.providerOrderId, amount: payment.amountPaise } : null,
        };
      }

      await move(tx, schema.payments, PAYMENT, eq(schema.payments.id, payment.id), "captured", {
        providerPaymentId: args.providerPaymentId,
        method: args.method ?? null,
        raw: (args.raw ?? null) as never,
        attempts: sql`${schema.payments.attempts} + 1`,
      });
      const lost = (reason: string) =>
        move(tx, schema.bookings, BOOKING, eq(schema.bookings.id, booking.id), "failed").then(
          () => ({
            status: "seat_lost" as const,
            bookingId: booking.id,
            paymentRowId: payment.id,
            amount: payment.amountPaise,
            reason,
          }),
        );

      if (!canMove(BOOKING, booking.status, "paid"))
        return lost("This booking was closed before the payment arrived");
      if (show?.status !== "scheduled") return lost("The show was cancelled");
      if (booking.status === "expired") {
        const [credit] = await tx
          .select({ id: schema.accountLedger.id })
          .from(schema.accountLedger)
          .where(
            and(
              eq(schema.accountLedger.bookingId, booking.id),
              eq(schema.accountLedger.reason, "redeem"),
            ),
          )
          .limit(1);
        if (credit) return lost("The payment arrived after the booking expired");
      }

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
      if (othersHolding.length || alreadyBooked.length)
        return lost("Seats were no longer available when payment completed");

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
      await move(tx, schema.bookings, BOOKING, eq(schema.bookings.id, booking.id), "paid", {
        paidAt: new Date(),
        expiresAt: null,
      });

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
        stray: null,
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
        await move(db, schema.payments, PAYMENT, eq(schema.payments.id, p.id), "captured", {
          providerPaymentId: args.providerPaymentId,
        });
        const [b] = await db
          .select()
          .from(schema.bookings)
          .where(eq(schema.bookings.id, p.bookingId));
        if (b.status === "paid")
          return { status: "fulfilled" as const, bookingId: b.id, already: true, stray: null };
        await move(db, schema.bookings, BOOKING, eq(schema.bookings.id, b.id), "failed");
        return {
          status: "seat_lost" as const,
          bookingId: b.id,
          paymentRowId: p.id,
          amount: p.amountPaise,
          reason: "Seats were no longer available when payment completed",
        };
      }
      throw e;
    });

  if (outcome.status === "seat_lost") {
    const refund = await gatewayRefund(
      outcome.bookingId,
      outcome.amount,
      { reason: "seat_lost" },
      `booking:${outcome.bookingId}`,
    ).catch(() => null);
    await db
      .insert(schema.refunds)
      .values({
        bookingId: outcome.bookingId,
        paymentId: outcome.paymentRowId,
        providerRefundId: refund?.id ?? null,
        amountPaise: outcome.amount,
        percent: 100,
        reason: outcome.reason,
        status: refund ? (refund.status === "processed" ? "processed" : "processing") : "failed",
        initiatedBy: "system",
        timeline: [{ at: new Date().toISOString(), status: refund ? "initiated" : "failed" }],
      })
      .onConflictDoNothing();
    return { status: "seat_lost", bookingId: outcome.bookingId, refunded: !!refund };
  }

  if (outcome.status === "fulfilled" && "stray" in outcome && outcome.stray)
    await refundStrayCapture({
      providerPaymentId: args.providerPaymentId,
      providerOrderId: outcome.stray.orderId,
      source: "booking",
      amountPaise: outcome.stray.amount,
    });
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
    afterBookingPaid(outcome.bookingId).catch((e) => logError("notify", e, "afterBookingPaid"));
  }
  if (outcome.status === "fulfilled")
    return { status: "fulfilled", bookingId: outcome.bookingId, already: outcome.already };
  return outcome;
}

export async function markPaymentFailed(orderId: string, reason: string) {
  if (await markExtraOrderFailed(orderId)) return null;
  const [p] = await move(
    db,
    schema.payments,
    PAYMENT,
    eq(schema.payments.providerOrderId, orderId),
    "failed",
    { failureReason: reason.slice(0, 500), attempts: sql`${schema.payments.attempts} + 1` },
  );
  return p ?? null;
}

/** Marks stale pending bookings as expired. */
export async function expireStaleBookings() {
  const rows = await move(
    db,
    schema.bookings,
    BOOKING,
    lt(schema.bookings.expiresAt, new Date()),
    "expired",
  );
  return rows.length;
}
