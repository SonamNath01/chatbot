import { and, eq, isNull, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { getSeatMap, holdSeats, releaseExpiredHolds } from "@/lib/booking/holds";
import { resetFixtures } from "../helpers/fixtures";

let fx: Awaited<ReturnType<typeof resetFixtures>>;
beforeEach(async () => {
  fx = await resetFixtures();
});

const seat = (label: string) => fx.seats.find((s) => s.label === label)!;

describe("seat holds under contention", () => {
  it("20 parallel holds on the same seat produce exactly 1 success", async () => {
    const target = seat("C5");
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => holdSeats({ showId: fx.show.id, seatIds: [target.id], sessionId: `session-${i}` })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.code === "SEAT_UNAVAILABLE")).toBe(true);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.seatHolds).where(eq(schema.seatHolds.seatId, target.id));
    expect(n).toBe(1);
  });

  it("overlapping multi-seat holds are all-or-nothing", async () => {
    const [a, b, c] = ["D3", "D4", "D5"].map((l) => seat(l).id);
    const results = await Promise.all([
      holdSeats({ showId: fx.show.id, seatIds: [a, b], sessionId: "x" }),
      holdSeats({ showId: fx.show.id, seatIds: [b, c], sessionId: "y" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const holds = await db.select().from(schema.seatHolds);
    expect(holds).toHaveLength(2);
    expect(new Set(holds.map((h) => h.sessionId)).size).toBe(1);
  });

  it("enforces the 10-seat limit", async () => {
    const ids = fx.seats.filter((s) => s.category === "prime").slice(0, 11).map((s) => s.id);
    const r = await holdSeats({ showId: fx.show.id, seatIds: ids, sessionId: "greedy" });
    expect(r).toMatchObject({ ok: false, code: "TOO_MANY_SEATS" });
  });

  it("lets the same session re-hold and extend its seats", async () => {
    const id = seat("C6").id;
    expect((await holdSeats({ showId: fx.show.id, seatIds: [id], sessionId: "me" })).ok).toBe(true);
    expect((await holdSeats({ showId: fx.show.id, seatIds: [id], sessionId: "me" })).ok).toBe(true);
    expect((await holdSeats({ showId: fx.show.id, seatIds: [id], sessionId: "you" })).ok).toBe(false);
  });

  it("releases expired holds on read and by the job", async () => {
    const id = seat("C7").id;
    await db.insert(schema.seatHolds).values({ showId: fx.show.id, seatId: id, sessionId: "old", expiresAt: new Date(Date.now() - 1000) });
    const map = await getSeatMap(fx.show.id, "new");
    expect(map.seats.find((s) => s.id === id)?.state).toBe("available");
    await db.insert(schema.seatHolds).values({ showId: fx.show.id, seatId: id, sessionId: "old", expiresAt: new Date(Date.now() - 1000) });
    expect(await releaseExpiredHolds()).toBe(1);
    expect((await holdSeats({ showId: fx.show.id, seatIds: [id], sessionId: "new" })).ok).toBe(true);
  });
});

describe("payment fulfilment", () => {
  async function pendingBooking(sessionId = "buyer") {
    const ids = [seat("E5").id, seat("E6").id];
    expect((await holdSeats({ showId: fx.show.id, seatIds: ids, sessionId })).ok).toBe(true);
    return createBooking({ showId: fx.show.id, sessionId, contact: { phone: "98765 43210" } });
  }

  it("double webhook + callback produce exactly 1 paid booking", async () => {
    const b = await pendingBooking();
    const calls = await Promise.all([
      fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_1" }),
      fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_1" }),
      fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_1" }),
    ]);
    expect(calls.filter((c) => c.status === "fulfilled" && !c.already)).toHaveLength(1);
    expect(calls.every((c) => c.status === "fulfilled")).toBe(true);
    const seats = await db.select().from(schema.bookingSeats).where(eq(schema.bookingSeats.bookingId, b.bookingId));
    expect(seats).toHaveLength(2);
    const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, b.bookingId) });
    expect(booking?.status).toBe("paid");
    const holds = await db.select().from(schema.seatHolds);
    expect(holds).toHaveLength(0);
  });

  it("refunds instead of double-selling when the seat was lost", async () => {
    const b = await pendingBooking("slow");
    await db.update(schema.seatHolds).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await holdSeats({ showId: fx.show.id, seatIds: [seat("E5").id], sessionId: "fast" })).ok).toBe(true);
    const r = await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_2" });
    expect(r.status).toBe("seat_lost");
    const active = await db.select().from(schema.bookingSeats).where(and(eq(schema.bookingSeats.showId, fx.show.id), isNull(schema.bookingSeats.releasedAt)));
    expect(active).toHaveLength(0);
    const refund = await db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, b.bookingId) });
    expect(refund?.amountPaise).toBe(b.amountPaise);
  });

  it("ignores unknown orders", async () => {
    expect(await fulfilPayment({ orderId: "order_nope", providerPaymentId: "pay_x" })).toEqual({ status: "unknown_order" });
  });

  it("a booked seat can't be held", async () => {
    const b = await pendingBooking();
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_3" });
    const r = await holdSeats({ showId: fx.show.id, seatIds: [seat("E5").id], sessionId: "late" });
    expect(r).toMatchObject({ ok: false, code: "SEAT_UNAVAILABLE" });
  });
});
