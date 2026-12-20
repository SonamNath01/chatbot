import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { settleCounterPayment } from "@/lib/booking/orders";
import {
  applyRefundWebhook,
  cancelBooking,
  gatewayRefund,
  markCashRefunded,
  retryRefunds,
} from "@/lib/booking/refunds";
import { resetFixtures } from "../helpers/fixtures";

const gw = vi.hoisted(() => ({ failOn: "" }));
vi.mock("@/lib/booking/gateway", async (orig) => {
  const real = await orig<typeof import("@/lib/booking/gateway")>();
  return {
    ...real,
    refundPayment: async (pid: string, amount: number, notes: Record<string, string>) => {
      if (pid === gw.failOn) throw new Error("gateway down");
      return real.refundPayment(pid, amount, notes);
    },
  };
});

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

  it("never refunds more than owed when a split refund is retried after a part failed", async () => {
    const id = await paid();
    await db
      .update(schema.payments)
      .set({ providerPaymentId: "split_x" })
      .where(eq(schema.payments.bookingId, id));
    await db.insert(schema.bookingOrders).values(
      [40000, 60000].map((amountPaise, i) => ({
        bookingId: id,
        kind: "share" as const,
        provider: "test",
        providerOrderId: `order_share_${i}`,
        providerPaymentId: `pay_test_share_${i}`,
        amountPaise,
        status: "paid" as const,
      })),
    );
    gw.failOn = "pay_test_share_1";
    await expect(gatewayRefund(id, 50000, {}, "change:a")).rejects.toThrow("gateway down");
    gw.failOn = "";
    await gatewayRefund(id, 50000, {}, "change:a");
    await gatewayRefund(id, 50000, {}, "change:a");
    const shares = await db
      .select()
      .from(schema.bookingOrders)
      .where(and(eq(schema.bookingOrders.bookingId, id), eq(schema.bookingOrders.kind, "share")));
    const total = shares.reduce((n, s) => n + Number(s.payload.refundedPaise ?? 0), 0);
    expect(total).toBe(50000);
  });
});
