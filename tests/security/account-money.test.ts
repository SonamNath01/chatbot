import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { balance, refundToWallet } from "@/lib/account/ledger";
import { completeOrder, failOrder, startOrder } from "@/lib/account/orders";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { invalidateBookingSettings } from "@/lib/booking/settings";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const PHONE = "+919876500088";
let fx: Awaited<ReturnType<typeof resetFixtures>>;
beforeEach(async () => {
  fx = await resetFixtures({ hoursAhead: 10 });
  await db.execute(sql`truncate account_ledger`);
  invalidateBookingSettings();
});

async function paid(labels: string[], session = "w") {
  const seatIds = labels.map((l) => fx.seats.find((s) => s.label === l)!.id);
  await holdSeats({ showId: fx.show.id, seatIds, sessionId: session });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: session,
    contact: { phone: PHONE },
  });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: `pay_test_${session}` });
  return b.bookingId;
}

describe("refund to wallet", () => {
  it("re-checks the policy under the lock, so a ticket checked in meanwhile isn't refunded", async () => {
    const id = await paid(["D1", "D2"]);
    let run: Promise<unknown> = Promise.resolve();
    await db.transaction(async (tx) => {
      await tx.select().from(schema.bookings).where(eq(schema.bookings.id, id)).for("update");
      run = refundToWallet(id, PHONE);
      await new Promise((r) => setTimeout(r, 300));
      await tx
        .update(schema.bookings)
        .set({ status: "checked_in" })
        .where(eq(schema.bookings.id, id));
    });
    await expect(run).rejects.toBeTruthy();
    expect(await balance("wallet", PHONE)).toBe(0);
    const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) });
    expect(b?.status).toBe("checked_in");
  });
});

describe("gift card and Pass orders", () => {
  it("still issue the card when a failed attempt is followed by a captured retry", async () => {
    await db.execute(sql`truncate account_orders, gift_cards cascade`);
    const o = await startOrder(PHONE, "gift_card", { amountPaise: 50000, language: "en" });
    await failOrder(o.orderId);
    const r = await completeOrder(o.orderId, "pay_retry");
    expect(r).toMatchObject({ kind: "gift_card" });
    const cards = await db.select().from(schema.giftCards);
    expect(cards).toHaveLength(1);
    expect(await completeOrder(o.orderId, "pay_retry")).toMatchObject({ already: true });
  });
});

describe("gift card redemption", () => {
  it("can't spend the same balance in two checkouts at once", async () => {
    const { addEntry } = await import("@/lib/account/ledger");
    const code = "MAXG-AAAA-BBBB-CCCC";
    await addEntry({ kind: "gift_card", ref: code, delta: 20000, reason: "issue", key: "gc-test" });
    const book = async (label: string, session: string) => {
      const seatIds = [fx.seats.find((s) => s.label === label)!.id];
      await holdSeats({ showId: fx.show.id, seatIds, sessionId: session });
      return createBooking({
        showId: fx.show.id,
        sessionId: session,
        contact: { email: `${session}@example.com` },
        redeem: { giftCard: code },
      });
    };
    const results = await Promise.allSettled([book("D1", "g1"), book("D2", "g2")]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect(await balance("gift_card", code)).toBeGreaterThanOrEqual(0);
  });
});
