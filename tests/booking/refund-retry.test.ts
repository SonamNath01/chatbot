import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { settleCounterPayment } from "@/lib/booking/orders";
import {
  applyRefundWebhook,
  cancelBooking,
  markCashRefunded,
  retryRefunds,
} from "@/lib/booking/refunds";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

let fx: Awaited<ReturnType<typeof resetFixtures>>;
beforeEach(async () => {
  fx = await resetFixtures({ hoursAhead: 10 });
  await db.execute(sql`truncate stray_captures`);
});

async function paid(payMode?: "counter") {
  await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[20].id], sessionId: "r" });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: "r",
    contact: { phone: "+91 98765 43210" },
    ...(payMode ? { payMode } : {}),
  } as never);
  if (payMode) await settleCounterPayment(b.bookingId);
  else await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_rr" });
  return b.bookingId;
}
const refundOf = (id: string) =>
  db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, id) });
const statusOf = async (id: string) =>
  (await db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) }))?.status;

describe("refund lifecycle", () => {
  it("retries a failed refund at most three times", async () => {
    const id = await paid();
    await cancelBooking({ bookingId: id, initiatedBy: "customer", reason: "x" });
    const r = await refundOf(id);
    const failed = { at: new Date().toISOString(), status: "failed" };
    await db
      .update(schema.refunds)
      .set({ status: "failed", timeline: [failed, failed, failed] })
      .where(eq(schema.refunds.id, r!.id));
    await db.update(schema.bookings).set({ status: "cancelled" }).where(eq(schema.bookings.id, id));
    expect(await retryRefunds()).toBe(0);
    await db
      .update(schema.refunds)
      .set({ timeline: [failed] })
      .where(eq(schema.refunds.id, r!.id));
    expect(await retryRefunds()).toBe(1);
    expect((await refundOf(id))?.status).toBe("processed");
    expect(await statusOf(id)).toBe("refunded");
  });

  it("closes a cash refund when the box office hands the money back", async () => {
    const id = await paid("counter");
    await cancelBooking({ bookingId: id, initiatedBy: "customer", reason: "x" });
    const r = await refundOf(id);
    expect(r).toMatchObject({ status: "processing" });
    expect(r?.providerRefundId).toMatch(/^counter_/);
    expect(await markCashRefunded(id, "Asha")).not.toBeNull();
    expect((await refundOf(id))?.status).toBe("processed");
    expect(await statusOf(id)).toBe("refunded");
    expect(await markCashRefunded(id, "Asha")).toBeNull();
  });

  it("closes a split refund only when every part is processed", async () => {
    const id = await paid();
    await cancelBooking({ bookingId: id, initiatedBy: "customer", reason: "x" });
    await db
      .update(schema.refunds)
      .set({ status: "processing", providerRefundId: "rfnd_a,rfnd_b" })
      .where(eq(schema.refunds.bookingId, id));
    await db.update(schema.bookings).set({ status: "cancelled" }).where(eq(schema.bookings.id, id));
    await applyRefundWebhook("rfnd_a", "processed");
    expect((await refundOf(id))?.status).toBe("processing");
    await applyRefundWebhook("rfnd_b", "processed");
    expect((await refundOf(id))?.status).toBe("processed");
    expect(await statusOf(id)).toBe("refunded");
  });

  it("updates partial-cancel and change refunds from the webhook", async () => {
    const id = await paid();
    const [c] = await db
      .insert(schema.bookingChanges)
      .values({
        bookingId: id,
        kind: "partial_cancel",
        refundPaise: 100,
        providerRefundId: "rfnd_c",
        refundStatus: "processing",
        initiatedBy: "customer",
      })
      .returning();
    await applyRefundWebhook("rfnd_c", "failed");
    const row = () =>
      db.query.bookingChanges.findFirst({ where: eq(schema.bookingChanges.id, c.id) });
    expect((await row())?.refundStatus).toBe("failed");
    await retryRefunds();
    expect((await row())?.refundStatus).toBe("processed");
  });
});
