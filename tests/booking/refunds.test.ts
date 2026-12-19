import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { findBookingByCodeAndContact } from "@/lib/booking/lookup";
import { cancelBooking, quoteBookingCancellation } from "@/lib/booking/refunds";
import { resetFixtures } from "../helpers/fixtures";

async function paidBooking(hoursAhead: number) {
  const fx = await resetFixtures({ hoursAhead });
  const ids = fx.seats.filter((s) => s.category === "prime").slice(0, 2).map((s) => s.id);
  await holdSeats({ showId: fx.show.id, seatIds: ids, sessionId: "s" });
  const b = await createBooking({ showId: fx.show.id, sessionId: "s", contact: { phone: "+91 98765 43210" }, fnb: [{ itemId: fx.combo.id, qty: 1 }] });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_r" });
  return { fx, b };
}

describe("cancellation & refunds", () => {
  it("refunds in full minus fee ≥4h before, frees seats and records a processed refund", async () => {
    const { fx, b } = await paidBooking(10);
    const quote = await quoteBookingCancellation(b.bookingId);
    expect(quote).toMatchObject({ allowed: true, percent: 100, refundPaise: 60000 + 42000 - 4000 });
    const r = await cancelBooking({ bookingId: b.bookingId, initiatedBy: "customer", reason: "Plans changed" });
    expect(r.refundPaise).toBe(quote.refundPaise);
    const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, b.bookingId) });
    expect(booking?.status).toBe("refunded");
    const refund = await db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, b.bookingId) });
    expect(refund?.status).toBe("processed");
    expect(refund?.timeline.map((t) => t.status)).toEqual(["requested", "processing", "processed"]);
    expect((await holdSeats({ showId: fx.show.id, seatIds: [booking!.breakdown.seats[0].seatId], sessionId: "next" })).ok).toBe(true);
  });

  it("refunds 50% between 4h and 1h", async () => {
    const { b } = await paidBooking(2);
    expect((await quoteBookingCancellation(b.bookingId)).percent).toBe(50);
  });

  it("refuses under 1h", async () => {
    const { b } = await paidBooking(0.5);
    await expect(cancelBooking({ bookingId: b.bookingId, initiatedBy: "customer", reason: "x" })).rejects.toMatchObject({ code: "CANCEL_NOT_ALLOWED" });
  });

  it("refuses to cancel twice", async () => {
    const { b } = await paidBooking(10);
    await cancelBooking({ bookingId: b.bookingId, initiatedBy: "customer", reason: "x" });
    await expect(cancelBooking({ bookingId: b.bookingId, initiatedBy: "customer", reason: "x" })).rejects.toMatchObject({ code: "CANCEL_NOT_ALLOWED" });
  });

  it("look-up needs the code and the matching phone", async () => {
    const { b } = await paidBooking(10);
    expect(await findBookingByCodeAndContact(b.code, "9876543210")).not.toBeNull();
    expect(await findBookingByCodeAndContact(b.code.toLowerCase(), "+91 98765-43210")).not.toBeNull();
    expect(await findBookingByCodeAndContact(b.code, "9999999999")).toBeNull();
    expect(await findBookingByCodeAndContact("IVXXXXXX", "9876543210")).toBeNull();
  });
});
