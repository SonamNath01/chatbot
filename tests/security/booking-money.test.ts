import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { cancelSeats, changeBooking } from "@/lib/booking/changes";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { cancelBooking, refundedSoFar } from "@/lib/booking/refunds";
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

const refundRows = async (bookingId: string) =>
  (await db.select().from(schema.refunds).where(eq(schema.refunds.bookingId, bookingId))).reduce(
    (s, r) => s + r.amountPaise,
    0,
  );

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

  it("keeps a full cancel within the policy when it races a partial cancel", async () => {
    const b = await paid(["D1", "D2"]);
    const partial = { bookingId: b.bookingId, seatIds: ids("D1"), initiatedBy: "c", reason: "x" };
    const full = { bookingId: b.bookingId, initiatedBy: "c", reason: "x" };
    let runs: Promise<unknown>[] = [];
    await db.transaction(async (tx) => {
      await tx
        .select()
        .from(schema.bookings)
        .where(eq(schema.bookings.id, b.bookingId))
        .for("update");
      const first = cancelSeats(partial);
      await new Promise((r) => setTimeout(r, 200));
      runs = [first, cancelBooking(full)];
      await new Promise((r) => setTimeout(r, 200));
    });
    await Promise.allSettled(runs);
    const total = (await refundedSoFar(b.bookingId)) + (await refundRows(b.bookingId));
    expect(total).toBeLessThanOrEqual(2 * (30000 - 2000));
  });
});

describe("offer limits", () => {
  it("can't dodge the per-mobile coupon cap with an email-only booking", async () => {
    await db.insert(schema.offers).values({
      code: "FLAT50",
      kind: "promo",
      title: { en: "x", hi: "x", gu: "x" },
      description: { en: "x", hi: "x", gu: "x" },
      benefit: { type: "flat", amountPaise: 5000, appliesTo: "tickets" },
      validFrom: new Date(0),
      validTo: new Date(Date.now() + 86400_000),
    });
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "m" });
    await expect(
      createBooking({
        showId: fx.show.id,
        sessionId: "m",
        offerCode: "FLAT50",
        contact: { email: "fresh-123@example.com" },
      }),
    ).rejects.toMatchObject({ code: "OFFER_INVALID" });
  });
});
