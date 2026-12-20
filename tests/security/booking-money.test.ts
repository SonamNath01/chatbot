import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { cancelSeats, changeBooking } from "@/lib/booking/changes";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { refundedSoFar } from "@/lib/booking/refunds";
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

const ids = (...labels: string[]) => labels.map((l) => fx.seats.find((s) => s.label === l)!.id);

async function paid(labels: string[], session = "s") {
  await holdSeats({ showId: fx.show.id, seatIds: ids(...labels), sessionId: session });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: session,
    contact: { phone: "+919876500077" },
  });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: `pay_test_${session}` });
  return b;
}

describe("refund races", () => {
  it("applies a cheaper change once when it is confirmed twice at the same time", async () => {
    const b = await paid(["D1", "D2"]);
    await holdSeats({ showId: fx.show.id, seatIds: ids("A1", "A2"), sessionId: "s" });
    const args = { bookingId: b.bookingId, sessionId: "s", toShowId: fx.show.id, initiatedBy: "c" };
    const results = await Promise.allSettled([changeBooking(args), changeBooking(args)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await refundedSoFar(b.bookingId)).toBe(16000);
    const active = await db
      .select()
      .from(schema.bookingSeats)
      .where(eq(schema.bookingSeats.bookingId, b.bookingId));
    expect(active.filter((s) => !s.releasedAt)).toHaveLength(2);
  });

  it("does not refund a seat again when a change races a partial cancel", async () => {
    const b = await paid(["D1", "D2"]);
    await holdSeats({ showId: fx.show.id, seatIds: ids("A1", "A2"), sessionId: "s" });
    const args = { bookingId: b.bookingId, sessionId: "s", toShowId: fx.show.id, initiatedBy: "c" };
    const cancel = { bookingId: b.bookingId, seatIds: ids("D1"), initiatedBy: "c", reason: "x" };
    await Promise.allSettled([cancelSeats(cancel), changeBooking(args)]);
    expect(await refundedSoFar(b.bookingId)).toBeLessThanOrEqual(28000);
  });
});
