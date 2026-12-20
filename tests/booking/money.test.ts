import { eq, sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { completeOrder, startOrder } from "@/lib/account/orders";
import { signSha256 } from "@/lib/account/signature";
import { cancelShowAndRefund } from "@/lib/booking/orders";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

async function pendingBooking(hoursAhead = 10) {
  const fx = await resetFixtures({ hoursAhead });
  await db.execute(sql`truncate stray_captures, account_ledger`);
  const ids = fx.seats
    .filter((s) => s.category === "prime")
    .slice(0, 2)
    .map((s) => s.id);
  await holdSeats({ showId: fx.show.id, seatIds: ids, sessionId: "s" });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: "s",
    contact: { phone: "+91 98765 43210" },
  });
  return { fx, b, ids };
}
const bookingOf = (id: string) =>
  db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) });
const refundOf = (id: string) =>
  db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, id) });

describe("money state guards", () => {
  it("a cancelled show can't be held, booked or paid", async () => {
    const { fx, b } = await pendingBooking();
    await db
      .update(schema.shows)
      .set({ status: "cancelled" })
      .where(eq(schema.shows.id, fx.show.id));
    await expect(
      holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "x" }),
    ).rejects.toMatchObject({ code: "SHOW_NOT_FOUND" });
    const r = await fulfilPayment({
      orderId: b.payment.orderId,
      providerPaymentId: "pay_test_late",
    });
    expect(r).toMatchObject({ status: "seat_lost", refunded: true });
    expect((await bookingOf(b.bookingId))?.status).toBe("failed");
    expect(await refundOf(b.bookingId)).toMatchObject({
      amountPaise: b.amountPaise,
      reason: "The show was cancelled",
    });
  });

  it("a late payment on an expired booking that used credits is refunded, not honoured", async () => {
    const { b } = await pendingBooking();
    await db.insert(schema.accountLedger).values({
      kind: "wallet",
      phoneKey: "x",
      delta: -5000,
      reason: "redeem",
      bookingId: b.bookingId,
      key: `redeem:wallet:${b.bookingId}`,
    });
    await db
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(eq(schema.bookings.id, b.bookingId));
    const r = await fulfilPayment({
      orderId: b.payment.orderId,
      providerPaymentId: "pay_test_late",
    });
    expect(r.status).toBe("seat_lost");
    expect((await bookingOf(b.bookingId))?.status).toBe("failed");
  });

  it("a late payment on an expired booking without credits still counts", async () => {
    const { b } = await pendingBooking();
    await db
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(eq(schema.bookings.id, b.bookingId));
    expect(
      await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_late" }),
    ).toMatchObject({ status: "fulfilled", already: false });
  });

  it("a second capture on a paid order is recorded and refunded once", async () => {
    const { b } = await pendingBooking();
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_one" });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_one" });
    expect(await db.select().from(schema.strayCaptures)).toHaveLength(0);
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_two" });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_two" });
    const stray = await db.select().from(schema.strayCaptures);
    expect(stray).toMatchObject([
      {
        providerPaymentId: "pay_test_two",
        amountPaise: b.amountPaise,
        status: "processed",
        source: "booking",
      },
    ]);
    expect((await bookingOf(b.bookingId))?.status).toBe("paid");
  });

  it("a second capture on a paid gift-card order is refunded, the card is issued once", async () => {
    await resetFixtures();
    await db.execute(sql`truncate account_orders, gift_cards, stray_captures cascade`);
    const o = await startOrder("+919876500077", "gift_card", {
      amountPaise: 50000,
      language: "en",
    });
    await completeOrder(o.orderId, "pay_test_a");
    expect(await completeOrder(o.orderId, "pay_test_b")).toMatchObject({ already: true });
    expect(await db.select().from(schema.giftCards)).toHaveLength(1);
    expect(await db.select().from(schema.strayCaptures)).toMatchObject([
      { providerPaymentId: "pay_test_b", source: "account_order", amountPaise: 50000 },
    ]);
  });

  it("a POS cancellation expires pending bookings, refunds paid ones, and can't be undone", async () => {
    const { fx, b } = await pendingBooking();
    const seats2 = fx.seats
      .filter((s) => s.category === "classic")
      .slice(0, 1)
      .map((s) => s.id);
    await holdSeats({ showId: fx.show.id, seatIds: seats2, sessionId: "p" });
    const paid = await createBooking({
      showId: fx.show.id,
      sessionId: "p",
      contact: { phone: "+91 98765 43211" },
    });
    await fulfilPayment({ orderId: paid.payment.orderId, providerPaymentId: "pay_test_p" });
    process.env.POS_WEBHOOK_SECRET = "pos-secret";
    const { POST: pos } = await import("@/app/api/webhooks/pos/route");
    const send = (eventId: string, status: string) => {
      const body = JSON.stringify({ eventId, showId: fx.show.id, status });
      return pos(
        new Request("http://x/api/webhooks/pos", {
          method: "POST",
          body,
          headers: { "x-pos-signature": signSha256(body, "pos-secret") },
        }),
      );
    };
    expect((await send("e1", "cancelled")).status).toBe(200);
    expect((await bookingOf(b.bookingId))?.status).toBe("expired");
    expect((await bookingOf(paid.bookingId))?.status).toBe("refunded");
    expect(await refundOf(paid.bookingId)).toMatchObject({
      amountPaise: paid.amountPaise,
      percent: 100,
    });
    expect(
      await db.select().from(schema.seatHolds).where(eq(schema.seatHolds.showId, fx.show.id)),
    ).toHaveLength(0);
    await send("e2", "scheduled");
    expect(
      (await db.query.shows.findFirst({ where: eq(schema.shows.id, fx.show.id) }))?.status,
    ).toBe("cancelled");
    expect(await cancelShowAndRefund(fx.show.id, "again", "x")).toBeNull();
  });
});
