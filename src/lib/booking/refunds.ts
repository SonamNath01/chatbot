import "server-only";
import { randomBytes } from "node:crypto";
import { and, type AnyColumn, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { publish } from "@/lib/realtime/bus";
import { getCancellationPolicy } from "@/lib/settings";
import type { CancellationQuote } from "@/lib/types";
import { quoteCancellation } from "./cancellation";
import { BookingError } from "./errors";
import { BOOKING, CHANGE_REFUND, move, REFUND, STRAY } from "@/lib/states";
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

type ShareRefund = { key: string; id: string; paise: number; status: "processed" | "processing" };

/**
 * Refunds through whatever took the money: the gateway payment, each split share in turn,
 * or the box office for cash. Returns null when nothing was captured. `key` names this refund, so a
 * retry only sends what it still owes and never pays the same refund twice.
 */
export async function gatewayRefund(
  bookingId: string,
  amountPaise: number,
  notes: Record<string, string>,
  key: string,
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
  const tagged = { ...notes, refundKey: key };
  if (!pid.startsWith("split_")) return refundPayment(pid, amountPaise, tagged);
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
  const done = shares.flatMap((s) =>
    ((s.payload.refunds ?? []) as ShareRefund[]).filter((r) => r.key === key),
  );
  let left = amountPaise - done.reduce((n, r) => n + r.paise, 0);
  for (const share of shares) {
    if (left <= 0) break;
    const already = Number(share.payload.refundedPaise ?? 0);
    const take = Math.min(left, share.amountPaise - already);
    if (take <= 0 || !share.providerPaymentId) continue;
    const r = await refundPayment(share.providerPaymentId, take, tagged);
    const entry: ShareRefund = { key, id: r.id, paise: take, status: r.status };
    done.push(entry);
    await db
      .update(schema.bookingOrders)
      .set({
        payload: {
          ...share.payload,
          refundedPaise: already + take,
          refunds: [...((share.payload.refunds ?? []) as ShareRefund[]), entry],
        },
      })
      .where(eq(schema.bookingOrders.id, share.id));
    left -= take;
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

  if (result.refund) await sendRefund(result.refund.id);
  return {
    bookingId: result.booking.id,
    refundPaise: result.refund?.amountPaise ?? 0,
    quote: result.quote,
  };
}

const step = (status: string, note?: string) =>
  sql`${schema.refunds.timeline} || ${JSON.stringify([{ at: new Date().toISOString(), status, ...(note ? { note } : {}) }])}::jsonb`;

/** Sends a requested or failed refund to whatever took the money. Claimed first, so two callers can't both pay out. */
export async function sendRefund(refundId: string) {
  const where = eq(schema.refunds.id, refundId);
  const [claimed] = await move(db, schema.refunds, REFUND, where, "processing", {
    timeline: step("processing"),
  });
  if (!claimed) return null;
  let note = "No captured payment to refund";
  const r = await gatewayRefund(
    claimed.bookingId,
    claimed.amountPaise,
    { bookingId: claimed.bookingId },
    `booking:${claimed.bookingId}`,
  ).catch((e) => {
    note = e instanceof Error ? e.message.slice(0, 200) : "gateway error";
    return null;
  });
  if (!r) {
    await move(db, schema.refunds, REFUND, where, "failed", { timeline: step("failed", note) });
    return null;
  }
  await db.update(schema.refunds).set({ providerRefundId: r.id }).where(where);
  if (r.status === "processed") await closeRefund(refundId);
  return r;
}

async function closeRefund(refundId: string, note?: string) {
  const [done] = await move(
    db,
    schema.refunds,
    REFUND,
    eq(schema.refunds.id, refundId),
    "processed",
    { timeline: step("processed", note) },
  );
  if (done) await markRefunded(done.bookingId);
  return done ?? null;
}

/** The box office handed the cash back for a pay-at-counter refund. */
export async function markCashRefunded(bookingId: string, by: string) {
  const r = await db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, bookingId) });
  if (!r?.providerRefundId?.startsWith("counter_") || r.status !== "processing") return null;
  return closeRefund(r.id, `Cash handed back by ${by}`);
}

/** Refunds for a partial cancel or a cheaper change. */
export async function sendChangeRefund(changeId: string) {
  const where = eq(schema.bookingChanges.id, changeId);
  const [c] = await move(
    db,
    schema.bookingChanges,
    CHANGE_REFUND,
    and(where, sql`${schema.bookingChanges.refundPaise} > 0`),
    "processing",
    { refundAttempts: sql`${schema.bookingChanges.refundAttempts} + 1` },
    "refundStatus",
  );
  if (!c) return;
  const r = await gatewayRefund(
    c.bookingId,
    c.refundPaise,
    { bookingId: c.bookingId, change: c.id },
    `change:${c.id}`,
  ).catch(() => null);
  await db
    .update(schema.bookingChanges)
    .set({ providerRefundId: r?.id ?? null, refundStatus: r?.status ?? "failed" })
    .where(and(where, eq(schema.bookingChanges.refundStatus, "processing")));
}

/** A goodwill refund that leaves the booking as it is, capped at what is left to refund. */
export async function goodwillRefund(bookingId: string, amountPaise: number, initiatedBy: string) {
  const change = await db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.id, bookingId))
      .for("update");
    if (!b?.paidAt) throw new BookingError("INVALID_STATE", "This booking was never paid.");
    const [full] = await tx
      .select({ n: schema.refunds.amountPaise })
      .from(schema.refunds)
      .where(eq(schema.refunds.bookingId, bookingId));
    const left = b.totalPaise - (await refundedSoFar(b.id, tx)) - (full?.n ?? 0);
    if (amountPaise > left)
      throw new BookingError(
        "INVALID_STATE",
        `Only ${(left / 100).toFixed(2)} is left to refund on this booking.`,
      );
    const [row] = await tx
      .insert(schema.bookingChanges)
      .values({ bookingId, kind: "goodwill", refundPaise: amountPaise, initiatedBy })
      .returning();
    return row;
  });
  await sendChangeRefund(change.id);
  return change;
}

/** Cron: retries failed or stuck refunds (three tries each); what still fails shows on the ops board. */
export async function retryRefunds() {
  const stale = new Date(Date.now() - 10 * 60_000);
  const refunds = await db
    .select()
    .from(schema.refunds)
    .where(
      or(
        eq(schema.refunds.status, "failed"),
        and(eq(schema.refunds.status, "requested"), lt(schema.refunds.createdAt, stale)),
      ),
    )
    .limit(50);
  let retried = 0;
  for (const r of refunds)
    if (r.timeline.filter((t) => t.status === "failed").length < 3) {
      await sendRefund(r.id);
      retried++;
    }
  const changes = await db
    .select({ id: schema.bookingChanges.id })
    .from(schema.bookingChanges)
    .where(
      and(
        lt(schema.bookingChanges.refundAttempts, 3),
        or(
          eq(schema.bookingChanges.refundStatus, "failed"),
          and(
            eq(schema.bookingChanges.refundStatus, "none"),
            sql`${schema.bookingChanges.refundPaise} > 0`,
            lt(schema.bookingChanges.createdAt, stale),
          ),
        ),
      ),
    )
    .limit(50);
  for (const c of changes) await sendChangeRefund(c.id);
  const strays = await db
    .select()
    .from(schema.strayCaptures)
    .where(and(eq(schema.strayCaptures.status, "failed"), lt(schema.strayCaptures.attempts, 3)))
    .limit(50);
  for (const st of strays) await retryStrayRefund(st.id);
  return retried + changes.length + strays.length;
}

export async function markRefunded(bookingId: string) {
  await move(db, schema.bookings, BOOKING, eq(schema.bookings.id, bookingId), "refunded");
}

/** A refund id, or one part of a split refund stored as "id1,id2". */
const partOf = (col: AnyColumn, id: string) => sql`${id} = any(string_to_array(${col}, ','))`;

/**
 * Razorpay says a refund finished or failed. Each part is remembered (`refund:<id>`), so a split
 * refund closes only when every part has been processed.
 */
export async function applyRefundWebhook(providerRefundId: string, status: "processed" | "failed") {
  await db
    .insert(schema.webhookEvents)
    .values({ id: `refund:${providerRefundId}`, source: "razorpay", type: status, payload: {} })
    .onConflictDoUpdate({ target: schema.webhookEvents.id, set: { type: status } });
  const settled = async (ids: string | null) => {
    const parts = (ids ?? "").split(",").filter(Boolean);
    if (status === "failed") return false;
    const rows = await db
      .select({ id: schema.webhookEvents.id })
      .from(schema.webhookEvents)
      .where(
        and(
          inArray(
            schema.webhookEvents.id,
            parts.map((p) => `refund:${p}`),
          ),
          eq(schema.webhookEvents.type, "processed"),
        ),
      );
    return rows.length === parts.length;
  };

  const r = await db.query.refunds.findFirst({
    where: partOf(schema.refunds.providerRefundId, providerRefundId),
  });
  if (r && (await settled(r.providerRefundId))) await closeRefund(r.id);
  if (r && status === "failed")
    await move(db, schema.refunds, REFUND, eq(schema.refunds.id, r.id), "failed", {
      timeline: step("failed", "Refund failed at the bank"),
    });

  const c = await db.query.bookingChanges.findFirst({
    where: partOf(schema.bookingChanges.providerRefundId, providerRefundId),
  });
  if (c && (status === "failed" || (await settled(c.providerRefundId))))
    await move(
      db,
      schema.bookingChanges,
      CHANGE_REFUND,
      eq(schema.bookingChanges.id, c.id),
      status,
      {},
      "refundStatus",
    );

  await move(
    db,
    schema.strayCaptures,
    STRAY,
    eq(schema.strayCaptures.providerRefundId, providerRefundId),
    status,
  );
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
  if (row) await payStray(row);
}

async function payStray(row: typeof schema.strayCaptures.$inferSelect) {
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

export async function retryStrayRefund(id: string) {
  const [row] = await move(
    db,
    schema.strayCaptures,
    STRAY,
    eq(schema.strayCaptures.id, id),
    "processing",
  );
  if (row) await payStray(row);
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
