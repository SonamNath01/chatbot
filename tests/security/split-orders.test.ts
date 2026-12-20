import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment, markPaymentFailed } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { bookingSweep, createSplitShares } from "@/lib/booking/orders";
import { invalidateBookingSettings } from "@/lib/booking/settings";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

let fx: Awaited<ReturnType<typeof resetFixtures>>;
beforeEach(async () => {
  fx = await resetFixtures({ hoursAhead: 10 });
  invalidateBookingSettings();
});

async function split() {
  const seatIds = ["D1", "D2"].map((l) => fx.seats.find((s) => s.label === l)!.id);
  await holdSeats({ showId: fx.show.id, seatIds, sessionId: "g" });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: "g",
    contact: { phone: "+919876500300" },
    payMode: "split",
  });
  return { b, shares: await createSplitShares(b.bookingId, 2) };
}
const order = async (id: string) =>
  (await db.select().from(schema.bookingOrders).where(eq(schema.bookingOrders.id, id)))[0];

describe("split shares", () => {
  it("count a friend's capture that follows a failed attempt", async () => {
    const { shares } = await split();
    await markPaymentFailed(shares[0].providerOrderId, "declined");
    await fulfilPayment({ orderId: shares[0].providerOrderId, providerPaymentId: "pay_retry" });
    expect(await order(shares[0].id)).toMatchObject({
      status: "paid",
      providerPaymentId: "pay_retry",
    });
  });

  it("refund a friend who pays a share after the organiser paid in full", async () => {
    const { b, shares } = await split();
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_full" });
    await bookingSweep();
    expect((await order(shares[1].id)).status).toBe("void");
    await fulfilPayment({ orderId: shares[1].providerOrderId, providerPaymentId: "pay_late" });
    expect((await bookingSweep()).splitRefunds).toBe(1);
    expect((await order(shares[1].id)).status).toBe("refunded");
  });
});
