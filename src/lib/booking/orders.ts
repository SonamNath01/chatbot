import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { completeChangeOrder } from "./changes";
import { intervalAt } from "./config";
import { BookingError } from "./errors";
import { createOrder, gatewayName, refundPayment } from "./gateway";
import { BOOKING, move, SHOW } from "@/lib/states";
import { cancelBooking, refundStrayCapture, retryRefunds } from "./refunds";
import { getBookingSettings } from "./settings";
import { hmac, safeEqual } from "./tickets";

const keyId = () =>
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || undefined;

/** Even split in paise; the first share takes the remainder. */
export function splitAmounts(totalPaise: number, shares: number) {
  const each = Math.floor(totalPaise / shares);
  return Array.from({ length: shares }, (_, i) =>
    i === 0 ? totalPaise - each * (shares - 1) : each,
  );
}

export const shareToken = (orderId: string) => hmac(`share.${orderId}`).slice(0, 22);
export const verifyShareToken = (orderId: string, token: string | null | undefined) =>
  !!token && safeEqual(shareToken(orderId), token);

/** Splits a pending booking into per-friend payment orders. The booking is confirmed when every share is paid. */
export async function createSplitShares(bookingId: string, shares: number) {
  const settings = await getBookingSettings();
  if (shares < 2 || shares > settings.split.maxShares)
    throw new BookingError(
      "PAYMENT_INVALID",
      `Split between 2 and ${settings.split.maxShares} people.`,
    );
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (b?.status !== "pending")
    throw new BookingError("INVALID_STATE", "This booking can't be split now.");
  const existing = await db
    .select()
    .from(schema.bookingOrders)
    .where(
      and(eq(schema.bookingOrders.bookingId, bookingId), eq(schema.bookingOrders.kind, "share")),
    );
  if (existing.length) return existing;
  const amounts = splitAmounts(b.totalPaise, Math.min(shares, b.totalPaise / 100));
  const rows = [];
  for (const [i, amountPaise] of amounts.entries()) {
    const order = await createOrder({
      amountPaise,
      receipt: `${b.code}-${i + 1}`,
      notes: { bookingId, kind: "share" },
    });
    rows.push({
      bookingId,
      kind: "share" as const,
      provider: order.provider,
      providerOrderId: order.id,
      amountPaise,
      label: `${i + 1}/${amounts.length}`,
    });
  }
  return db.insert(schema.bookingOrders).values(rows).returning();
}

/** Interval snacks ordered from the ticket during the film; paid separately, collected at the interval. */
export async function createSnackOrder(args: {
  bookingId: string;
  items: { itemId: string; qty: number }[];
}) {
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, args.bookingId) });
  if (!b || (b.status !== "paid" && b.status !== "checked_in"))
    throw new BookingError("INVALID_STATE", "Snacks can be added to confirmed tickets only.");
  const [show, settings] = await Promise.all([
    db.query.shows.findFirst({ where: eq(schema.shows.id, b.showId) }),
    getBookingSettings(),
  ]);
  const film =
    show && (await db.query.films.findFirst({ where: eq(schema.films.id, show.filmId) }));
  if (!show || !film) throw new BookingError("SHOW_NOT_FOUND", "We couldn't find that show.");
  const interval = intervalAt(show.startsAt, film.runtimeMin, settings.preShowMinutes);
  if (Date.now() > interval.getTime() - settings.intervalOrderCutoffMinutes * 60_000)
    throw new BookingError("INVALID_STATE", "Interval orders have closed for this show.");
  const wanted = args.items.filter((i) => i.qty > 0);
  const items = wanted.length
    ? await db
        .select()
        .from(schema.fnbItems)
        .where(
          and(
            inArray(
              schema.fnbItems.id,
              wanted.map((i) => i.itemId),
            ),
            eq(schema.fnbItems.active, true),
          ),
        )
    : [];
  const lines = wanted.flatMap((w) => {
    const it = items.find((i) => i.id === w.itemId);
    return it
      ? [
          {
            itemId: it.id,
            label: it.name.en,
            qty: Math.min(10, Math.floor(w.qty)),
            unitPaise: it.pricePaise,
          },
        ]
      : [];
  });
  const amountPaise = lines.reduce((s, l) => s + l.qty * l.unitPaise, 0);
  if (!amountPaise) throw new BookingError("INVALID_STATE", "Pick at least one snack.");
  const order = await createOrder({
    amountPaise,
    receipt: `snk-${b.code}`,
    notes: { bookingId: b.id, kind: "snacks" },
  });
  const [row] = await db
    .insert(schema.bookingOrders)
    .values({
      bookingId: b.id,
      kind: "snacks",
      provider: order.provider,
      providerOrderId: order.id,
      amountPaise,
      label: `S${randomBytes(2).toString("hex").toUpperCase()}`,
      payload: { lines, pickupAt: interval.toISOString() },
    })
    .returning();
  return {
    order: row,
    amountPaise,
    pickupAt: interval.toISOString(),
    payment: { provider: gatewayName(), orderId: order.id, keyId: keyId() },
  };
}

/**
 * Applies a captured payment to an extra order (change, snacks, share). Returns null when the order id
 * is not an extra order, so the caller handles it as a booking payment.
 */
/** Split shares are paid by friends, who must not get the organiser's ticket link back. */
export async function isShareOrder(orderId: string) {
  const o = await db.query.bookingOrders.findFirst({
    where: eq(schema.bookingOrders.providerOrderId, orderId),
  });
  return o?.kind === "share";
}

/**
 * A capture counts after a failed attempt too. A share voided because the organiser paid in full is
 * still marked paid, so the sweep refunds the friend.
 */
export async function fulfilExtraOrder(args: { orderId: string; providerPaymentId: string }) {
  const [order] = await db
    .update(schema.bookingOrders)
    .set({ status: "paid", providerPaymentId: args.providerPaymentId, paidAt: new Date() })
    .where(
      and(
        eq(schema.bookingOrders.providerOrderId, args.orderId),
        or(
          inArray(schema.bookingOrders.status, ["created", "failed"]),
          and(eq(schema.bookingOrders.kind, "share"), eq(schema.bookingOrders.status, "void")),
        ),
      ),
    )
    .returning();
  if (!order) {
    const known = await db.query.bookingOrders.findFirst({
      where: eq(schema.bookingOrders.providerOrderId, args.orderId),
    });
    if (!known) return null;
    if (known.providerPaymentId !== args.providerPaymentId)
      await refundStrayCapture({
        providerPaymentId: args.providerPaymentId,
        providerOrderId: args.orderId,
        source: "order",
        amountPaise: known.amountPaise,
      });
    return { status: "fulfilled" as const, bookingId: known.bookingId, already: true };
  }
  if (order.kind === "change") {
    const ok = await completeChangeOrder(order);
    return ok
      ? { status: "fulfilled" as const, bookingId: order.bookingId, already: false }
      : { status: "seat_lost" as const, bookingId: order.bookingId, refunded: true };
  }
  if (order.kind === "share") {
    const [left] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.bookingOrders)
      .where(
        and(
          eq(schema.bookingOrders.bookingId, order.bookingId),
          eq(schema.bookingOrders.kind, "share"),
          ne(schema.bookingOrders.status, "paid"),
        ),
      );
    if (!left?.n) {
      const main = await db.query.payments.findFirst({
        where: eq(schema.payments.bookingId, order.bookingId),
      });
      if (main) {
        const { fulfilPayment } = await import("./fulfil");
        return fulfilPayment({
          orderId: main.providerOrderId,
          providerPaymentId: `split_${order.bookingId}`,
          method: "split",
        });
      }
    }
  }
  return { status: "fulfilled" as const, bookingId: order.bookingId, already: false };
}

export async function markExtraOrderFailed(orderId: string) {
  const [o] = await db
    .update(schema.bookingOrders)
    .set({ status: "failed" })
    .where(
      and(
        eq(schema.bookingOrders.providerOrderId, orderId),
        eq(schema.bookingOrders.status, "created"),
      ),
    )
    .returning();
  return o ?? null;
}

/** Box office takes cash for a reserve-now booking. */
export async function settleCounterPayment(bookingId: string) {
  const pay = await db.query.payments.findFirst({
    where: and(eq(schema.payments.bookingId, bookingId), eq(schema.payments.provider, "counter")),
  });
  if (!pay) throw new BookingError("PAYMENT_INVALID", "This isn't a pay-at-counter booking.");
  const { fulfilPayment } = await import("./fulfil");
  return fulfilPayment({
    orderId: pay.providerOrderId,
    providerPaymentId: `cash_${randomBytes(8).toString("hex")}`,
    method: "cash",
  });
}

/** Cancels a show once: holds go, unpaid bookings expire, paid ones are refunded in full. */
export async function cancelShowAndRefund(showId: string, reason: string, initiatedBy: string) {
  const [show] = await move(db, schema.shows, SHOW, eq(schema.shows.id, showId), "cancelled");
  if (!show) return null;
  await db.delete(schema.seatHolds).where(eq(schema.seatHolds.showId, showId));
  await move(
    db,
    schema.bookings,
    BOOKING,
    and(eq(schema.bookings.showId, showId), eq(schema.bookings.status, "pending")),
    "expired",
  );
  return refundCancelledShows(showId, `Show cancelled: ${reason}`, initiatedBy);
}

async function refundCancelledShows(showId: string | undefined, reason: string, by: string) {
  const stranded = await db
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(
      and(
        showId ? eq(schema.shows.id, showId) : undefined,
        eq(schema.shows.status, "cancelled"),
        inArray(schema.bookings.status, ["paid", "checked_in"]),
      ),
    )
    .limit(showId ? 10_000 : 200);
  let refundedPaise = 0;
  for (const b of stranded) {
    const r = await cancelBooking({
      bookingId: b.id,
      initiatedBy: by,
      reason,
      override: { refundPaise: Number.MAX_SAFE_INTEGER },
    }).catch(() => null);
    refundedPaise += r?.refundPaise ?? 0;
  }
  return { bookings: stranded.length, refundedPaise };
}

/**
 * Cron sweep: full refunds (fee included) for bookings on shows the cinema cancelled, and refunds of
 * split shares whose booking never completed or that the organiser then paid in full (unpaid shares
 * of a fully paid booking are voided so friends can't pay twice).
 */
export async function bookingSweep() {
  const stranded = await refundCancelledShows(undefined, "Show cancelled by the cinema", "system");

  const paidInFull = sql`exists (select 1 from payments p where p.booking_id = ${schema.bookings.id} and p.status = 'captured' and coalesce(p.method, '') <> 'split')`;
  await db
    .update(schema.bookingOrders)
    .set({ status: "void" })
    .where(
      and(
        eq(schema.bookingOrders.kind, "share"),
        eq(schema.bookingOrders.status, "created"),
        sql`exists (select 1 from payments p where p.booking_id = ${schema.bookingOrders.bookingId} and p.status = 'captured' and coalesce(p.method, '') <> 'split')`,
      ),
    );

  const orphanShares = await db
    .select({ order: schema.bookingOrders, bookingStatus: schema.bookings.status })
    .from(schema.bookingOrders)
    .innerJoin(schema.bookings, eq(schema.bookings.id, schema.bookingOrders.bookingId))
    .where(
      and(
        eq(schema.bookingOrders.kind, "share"),
        eq(schema.bookingOrders.status, "paid"),
        or(inArray(schema.bookings.status, ["expired", "failed"]), paidInFull),
      ),
    )
    .orderBy(asc(schema.bookingOrders.createdAt))
    .limit(200);
  for (const { order, bookingStatus } of orphanShares) {
    if (!order.providerPaymentId) continue;
    const r = await refundPayment(order.providerPaymentId, order.amountPaise, {
      bookingId: order.bookingId,
      reason:
        bookingStatus === "expired" || bookingStatus === "failed"
          ? "split_incomplete"
          : "split_paid_in_full",
    }).catch(() => null);
    if (r)
      await db
        .update(schema.bookingOrders)
        .set({ status: "refunded", payload: { ...order.payload, providerRefundId: r.id } })
        .where(eq(schema.bookingOrders.id, order.id));
  }

  await db
    .update(schema.bookingOrders)
    .set({ status: "void" })
    .where(
      and(
        eq(schema.bookingOrders.status, "created"),
        lt(schema.bookingOrders.createdAt, new Date(Date.now() - 6 * 3600_000)),
        isNull(schema.bookingOrders.providerPaymentId),
      ),
    );
  const refundRetries = await retryRefunds();
  return {
    cancelledShowRefunds: stranded.bookings,
    splitRefunds: orphanShares.length,
    refundRetries,
  };
}
