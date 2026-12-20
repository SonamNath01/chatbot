import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { resetFixtures } from "../helpers/fixtures";

async function pendingBooking(hoursAhead = 10) {
  const fx = await resetFixtures({ hoursAhead });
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
    await db
      .insert(schema.accountLedger)
      .values({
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
});
