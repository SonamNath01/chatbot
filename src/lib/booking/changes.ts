import "server-only";
import { and, eq, gt, inArray, isNull, ne } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { publish } from "@/lib/realtime/bus";
import { seatNet } from "./cancellation";
import { BookingError } from "./errors";
import { createOrder, gatewayName, refundPayment } from "./gateway";
import { dealPricesForShow, getOpenShow, getSessionHolds, getShowContext } from "./holds";
import { PAYMENT_GRACE_MINUTES } from "./pricing";
import {
  activeSeatIds,
  cancelBooking,
  cancelMessage,
  gatewayRefund,
  quoteBookingCancellation,
} from "./refunds";

type SeatLine = {
  seatId: string;
  label: string;
  category: (typeof schema.seats.$inferSelect)["category"];
  pricePaise: number;
};

const seatsChanged = (
  showId: string,
  seats: { seatId: string; label: string }[],
  state: "available" | "booked",
) =>
  publish(`show:${showId}`, {
    type: "seats",
    showId,
    changes: seats.map((s) => ({ seatId: s.seatId, label: s.label, state })),
  }).catch(() => {});

async function recordRefund(changeId: string, bookingId: string, refundPaise: number) {
  if (refundPaise <= 0) return;
  try {
    const r = await gatewayRefund(bookingId, refundPaise, { bookingId, change: changeId });
    await db
      .update(schema.bookingChanges)
      .set({ providerRefundId: r?.id ?? null, refundStatus: r?.status ?? "failed" })
      .where(eq(schema.bookingChanges.id, changeId));
  } catch {
    await db
      .update(schema.bookingChanges)
      .set({ refundStatus: "failed" })
      .where(eq(schema.bookingChanges.id, changeId));
  }
}

/** Cancels some seats of a paid booking and refunds them under the same policy. Cancelling every seat is a full cancellation. */
export async function cancelSeats(args: {
  bookingId: string;
  seatIds: string[];
  initiatedBy: string;
  reason: string;
}) {
  const active = await activeSeatIds(args.bookingId);
  const wanted = [...new Set(args.seatIds)].filter((id) => active?.includes(id));
  if (!active || !wanted.length)
    throw new BookingError("INVALID_STATE", "Pick the seats you want to cancel.");
  if (wanted.length === active.length) return { ...(await cancelBooking(args)), partial: false };

  const quote = await quoteBookingCancellation(args.bookingId, new Date(), wanted);
  if (!quote.allowed) throw new BookingError("CANCEL_NOT_ALLOWED", cancelMessage(quote), { quote });

  const result = await db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.id, args.bookingId))
      .for("update");
    if (b?.status !== "paid")
      throw new BookingError("INVALID_STATE", "This booking can't be changed.");
    const released = await tx
      .update(schema.bookingSeats)
      .set({ releasedAt: new Date() })
      .where(
        and(
          eq(schema.bookingSeats.bookingId, b.id),
          inArray(schema.bookingSeats.seatId, wanted),
          isNull(schema.bookingSeats.releasedAt),
        ),
      )
      .returning({ seatId: schema.bookingSeats.seatId, label: schema.bookingSeats.label });
    if (released.length !== wanted.length)
      throw new BookingError(
        "INVALID_STATE",
        "Those seats changed a moment ago. Reload and try again.",
      );
    await tx
      .update(schema.bookings)
      .set({ seatCount: active.length - wanted.length })
      .where(eq(schema.bookings.id, b.id));
    const [change] = await tx
      .insert(schema.bookingChanges)
      .values({
        bookingId: b.id,
        kind: "partial_cancel",
        fromShowId: b.showId,
        seatsOut: released.map((r) => r.label),
        feePaise: quote.feePaise,
        refundPaise: quote.refundPaise,
        refundStatus: quote.refundPaise > 0 ? "processing" : "none",
        initiatedBy: args.initiatedBy,
      })
      .returning();
    await tx.insert(schema.analyticsEvents).values({
      name: "booking_partial_cancel",
      channel: b.channel,
      showId: b.showId,
      props: { bookingId: b.id, seats: wanted.length, refundPaise: quote.refundPaise },
    });
    return { booking: b, released, change };
  });
  seatsChanged(result.booking.showId, result.released, "available");
  await recordRefund(result.change.id, result.booking.id, quote.refundPaise);
  return { bookingId: result.booking.id, refundPaise: quote.refundPaise, quote, partial: true };
}

export interface ChangeQuote {
  allowed: boolean;
  reason?: string;
  seats: SeatLine[];
  oldNetPaise: number;
  newTicketsPaise: number;
  feePaise: number;
  /** Positive: the customer pays this. Negative: refunded. */
  diffPaise: number;
  fromSeatIds: string[];
}

/** Moving to the seats this session holds on `toShowId`, valued against what the current seats cost. */
export async function quoteChange(args: {
  bookingId: string;
  sessionId: string;
  toShowId: string;
}): Promise<ChangeQuote> {
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, args.bookingId) });
  if (!b) throw new BookingError("BOOKING_NOT_FOUND", "We couldn't find that booking.");
  const [from, to, active, holds, cancel] = await Promise.all([
    getShowContext(b.showId),
    getOpenShow(args.toShowId),
    activeSeatIds(b.id),
    getSessionHolds(args.toShowId, args.sessionId),
    quoteBookingCancellation(b.id),
  ]);
  const { prices } = await dealPricesForShow(to);
  const seats = holds
    .map((h) => ({
      seatId: h.seatId,
      label: h.label,
      category: h.category,
      pricePaise: prices[h.category],
    }))
    .sort((x, y) => x.label.localeCompare(y.label, "en", { numeric: true }));
  const oldNetPaise = (active ?? []).reduce((s, id) => s + seatNet(b.breakdown, id), 0);
  const newTicketsPaise = seats.reduce((s, x) => s + x.pricePaise, 0);
  const feePaise =
    cancel.allowed && cancel.seatCount
      ? Math.round((cancel.feePaise / cancel.seatCount) * seats.length)
      : 0;
  const out = {
    seats,
    oldNetPaise,
    newTicketsPaise,
    feePaise,
    diffPaise: newTicketsPaise - oldNetPaise + feePaise,
    fromSeatIds: active ?? [],
  };
  const no = (reason: string): ChangeQuote => ({ ...out, allowed: false, reason });
  if (!cancel.allowed) return no(cancelMessage(cancel));
  if (to.filmId !== from.filmId) return no("You can move to another show of the same film.");
  if (to.status !== "scheduled" || to.startsAt.getTime() < Date.now() + 30 * 60_000)
    return no("That show is too soon or not running.");
  if (seats.length !== active?.length)
    return no(`Pick ${active?.length ?? 0} seats for the new show.`);
  return { ...out, allowed: true };
}

type ChangePlan = {
  sessionId: string;
  toShowId: string;
  seats: SeatLine[];
  feePaise: number;
  chargePaise: number;
  refundPaise: number;
  fromSeatIds?: string[];
};

/** Swaps the booking onto the new show and seats. Runs inside the caller's transaction. */
async function applyChange(tx: Tx, bookingId: string, plan: ChangePlan, initiatedBy: string) {
  const [b] = await tx
    .select()
    .from(schema.bookings)
    .where(eq(schema.bookings.id, bookingId))
    .for("update");
  if (b?.status !== "paid")
    throw new BookingError("INVALID_STATE", "This booking can't be changed.");
  const seatIds = plan.seats.map((s) => s.seatId);
  const released = await tx
    .update(schema.bookingSeats)
    .set({ releasedAt: new Date() })
    .where(and(eq(schema.bookingSeats.bookingId, b.id), isNull(schema.bookingSeats.releasedAt)))
    .returning({ seatId: schema.bookingSeats.seatId, label: schema.bookingSeats.label });
  if (
    plan.fromSeatIds &&
    (released.length !== plan.fromSeatIds.length ||
      released.some((r) => !plan.fromSeatIds!.includes(r.seatId)))
  )
    throw new BookingError(
      "INVALID_STATE",
      "This booking changed a moment ago. Reload and try again.",
    );
  const [taken, othersHolding] = await Promise.all([
    tx
      .select({ id: schema.bookingSeats.id })
      .from(schema.bookingSeats)
      .where(
        and(
          eq(schema.bookingSeats.showId, plan.toShowId),
          inArray(schema.bookingSeats.seatId, seatIds),
          isNull(schema.bookingSeats.releasedAt),
        ),
      ),
    tx
      .select({ id: schema.seatHolds.id })
      .from(schema.seatHolds)
      .where(
        and(
          eq(schema.seatHolds.showId, plan.toShowId),
          inArray(schema.seatHolds.seatId, seatIds),
          ne(schema.seatHolds.sessionId, plan.sessionId),
          gt(schema.seatHolds.expiresAt, new Date()),
        ),
      ),
  ]);
  if (taken.length || othersHolding.length)
    throw new BookingError("SEAT_UNAVAILABLE", "Those seats were just taken. Pick others.");
  await tx
    .insert(schema.bookingSeats)
    .values(plan.seats.map((s) => ({ bookingId: b.id, showId: plan.toShowId, ...s })));
  await tx
    .delete(schema.seatHolds)
    .where(
      and(eq(schema.seatHolds.showId, plan.toShowId), inArray(schema.seatHolds.seatId, seatIds)),
    );
  await tx
    .update(schema.bookings)
    .set({
      showId: plan.toShowId,
      seatCount: plan.seats.length,
      totalPaise: b.totalPaise + plan.chargePaise,
      breakdown: {
        ...b.breakdown,
        seats: plan.seats,
        ticketsPaise: plan.seats.reduce((s, x) => s + x.pricePaise, 0),
      },
    })
    .where(eq(schema.bookings.id, b.id));
  const [change] = await tx
    .insert(schema.bookingChanges)
    .values({
      bookingId: b.id,
      kind: "change",
      fromShowId: b.showId,
      toShowId: plan.toShowId,
      seatsOut: released.map((r) => r.label),
      seatsIn: plan.seats.map((s) => s.label),
      feePaise: plan.feePaise,
      chargePaise: plan.chargePaise,
      refundPaise: plan.refundPaise,
      refundStatus: plan.refundPaise > 0 ? "processing" : "none",
      initiatedBy,
    })
    .returning();
  return { fromShowId: b.showId, released, change };
}

async function afterChange(
  bookingId: string,
  plan: ChangePlan,
  done: Awaited<ReturnType<typeof applyChange>>,
) {
  seatsChanged(done.fromShowId, done.released, "available");
  seatsChanged(plan.toShowId, plan.seats, "booked");
  await recordRefund(done.change.id, bookingId, plan.refundPaise);
}

/** Moves a booking to another show or other seats. Charges the difference first when the new seats cost more. */
export async function changeBooking(args: {
  bookingId: string;
  sessionId: string;
  toShowId: string;
  initiatedBy: string;
}) {
  const q = await quoteChange(args);
  if (!q.allowed)
    throw new BookingError("CHANGE_NOT_ALLOWED", q.reason ?? "This booking can't be changed.");
  const plan: ChangePlan = {
    sessionId: args.sessionId,
    toShowId: args.toShowId,
    seats: q.seats,
    feePaise: q.feePaise,
    chargePaise: Math.max(0, q.diffPaise),
    refundPaise: Math.max(0, -q.diffPaise),
    fromSeatIds: q.fromSeatIds,
  };
  if (plan.chargePaise > 0) {
    const order = await createOrder({
      amountPaise: plan.chargePaise,
      receipt: `chg-${args.bookingId.slice(0, 8)}`,
      notes: { bookingId: args.bookingId, kind: "change" },
    });
    await db.insert(schema.bookingOrders).values({
      bookingId: args.bookingId,
      kind: "change",
      provider: order.provider,
      providerOrderId: order.id,
      amountPaise: plan.chargePaise,
      payload: { ...plan, initiatedBy: args.initiatedBy },
    });
    await db
      .update(schema.seatHolds)
      .set({ expiresAt: new Date(Date.now() + PAYMENT_GRACE_MINUTES * 60_000) })
      .where(
        and(
          eq(schema.seatHolds.showId, args.toShowId),
          eq(schema.seatHolds.sessionId, args.sessionId),
        ),
      );
    return {
      status: "payment_required" as const,
      quote: q,
      amountPaise: plan.chargePaise,
      payment: {
        provider: gatewayName(),
        orderId: order.id,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || undefined,
      },
    };
  }
  const done = await db.transaction((tx) =>
    applyChange(tx, args.bookingId, plan, args.initiatedBy),
  );
  await afterChange(args.bookingId, plan, done);
  return { status: "changed" as const, quote: q, refundPaise: plan.refundPaise };
}

/** Completes a paid change order. If the seats went meanwhile, the charge is refunded. */
export async function completeChangeOrder(order: typeof schema.bookingOrders.$inferSelect) {
  const plan = order.payload as unknown as ChangePlan & { initiatedBy: string };
  try {
    const done = await db.transaction((tx) =>
      applyChange(tx, order.bookingId, plan, plan.initiatedBy),
    );
    await afterChange(order.bookingId, plan, done);
    return true;
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    if (order.providerPaymentId) {
      await refundPayment(order.providerPaymentId, order.amountPaise, {
        bookingId: order.bookingId,
        reason: "change_failed",
      }).catch(() => null);
    }
    await db
      .update(schema.bookingOrders)
      .set({ status: "refunded" })
      .where(eq(schema.bookingOrders.id, order.id));
    return false;
  }
}
