import { eq, sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { getSales } from "@/lib/admin/analytics";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

describe("sales totals", () => {
  it("count snacks, gift cards and change refunds, and skip refunds of payments that never sold", async () => {
    const fx = await resetFixtures();
    await db.execute(sql`truncate account_orders cascade`);
    const book = async (seat: number, session: string) => {
      await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[seat].id], sessionId: session });
      return createBooking({
        showId: fx.show.id,
        sessionId: session,
        contact: { phone: "+91 98765 43210" },
      });
    };
    const a = await book(20, "a");
    await fulfilPayment({ orderId: a.payment.orderId, providerPaymentId: "pay_test_a" });
    const lost = await book(21, "b");
    await db
      .update(schema.shows)
      .set({ status: "cancelled" })
      .where(eq(schema.shows.id, fx.show.id));
    await fulfilPayment({ orderId: lost.payment.orderId, providerPaymentId: "pay_test_b" });
    await db
      .update(schema.shows)
      .set({ status: "scheduled" })
      .where(eq(schema.shows.id, fx.show.id));
    const now = new Date();
    await db.insert(schema.bookingOrders).values({
      bookingId: a.bookingId,
      kind: "snacks",
      provider: "test",
      providerOrderId: "o_s",
      amountPaise: 15000,
      status: "paid",
      paidAt: now,
    });
    await db.insert(schema.bookingChanges).values({
      bookingId: a.bookingId,
      kind: "partial_cancel",
      refundPaise: 2000,
      refundStatus: "processed",
      initiatedBy: "x",
    });
    await db.insert(schema.accountOrders).values({
      kind: "gift_card",
      phoneKey: "k",
      phoneEnc: "e",
      amountPaise: 50000,
      provider: "test",
      providerOrderId: "o_g",
      status: "paid",
      paidAt: now,
    });

    const range = {
      fromKey: "2026-01-01",
      toKey: "2026-01-01",
      from: new Date(now.getTime() - 3600_000),
      to: new Date(now.getTime() + 3600_000),
      cinemaId: null,
      days: 1,
    };
    const s = (await getSales(range)).current;
    expect(s.grossPaise).toBe(a.amountPaise + 15000 + 50000);
    expect(s.refundsPaise).toBe(2000);
    expect(s.aovPaise).toBe(a.amountPaise);
    const local = (await getSales({ ...range, cinemaId: fx.cinema.id })).current;
    expect(local.grossPaise).toBe(a.amountPaise + 15000);
  });
});
