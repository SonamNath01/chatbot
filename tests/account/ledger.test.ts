import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";

let sid = "s";
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const { createBooking, quoteOrder } = await import("@/lib/booking/checkout");
const { fulfilPayment } = await import("@/lib/booking/fulfil");
const { holdSeats } = await import("@/lib/booking/holds");
const { cancelBooking } = await import("@/lib/booking/refunds");
const { addEntry, balance, earnPoints, refundToWallet, settleLedger } =
  await import("@/lib/account/ledger");
const { accountFixtures, PHONE } = await import("./helpers");
const { pkey } = await import("@/lib/account/profile");

const GIFT = "MAXG-AAAA-BBBB-CCCC";

async function setup() {
  sid = "s";
  const fx = await accountFixtures("s");
  await addEntry({ kind: "points", phoneKey: pkey(PHONE), delta: 300, reason: "test", key: "p" });
  await addEntry({ kind: "wallet", phoneKey: pkey(PHONE), delta: 5000, reason: "test", key: "w" });
  await addEntry({ kind: "gift_card", ref: GIFT, delta: 20000, reason: "issue", key: "g" });
  const seatIds = fx.seats
    .filter((s) => s.category === "prime")
    .slice(0, 2)
    .map((s) => s.id);
  await holdSeats({ showId: fx.show.id, seatIds, sessionId: "s" });
  return fx;
}

const order = (showId: string) => ({
  showId,
  sessionId: "s",
  contact: { phone: "98765 43210" },
  redeem: { giftCard: "maxg aaaa bbbb cccc", points: 100, wallet: true },
});

describe("account credits at checkout", () => {
  beforeEach(() => {
    process.env.RATE_LIMIT_DISABLED = "1";
  });

  it("takes gift card, points and wallet off the total and reserves them on booking", async () => {
    const fx = await setup();
    const q = await quoteOrder(order(fx.show.id));
    expect(q.breakdown.credits?.map((c) => [c.kind, c.paise])).toEqual([
      ["gift_card", 20000],
      ["points", 10000],
      ["wallet", 5000],
    ]);
    const plain = await quoteOrder({ showId: fx.show.id, sessionId: "s" });
    expect(q.breakdown.totalPaise).toBe(plain.breakdown.totalPaise - 35000);

    const b = await createBooking(order(fx.show.id));
    expect(await balance("gift_card", GIFT)).toBe(0);
    expect(await balance("points", PHONE)).toBe(200);
    expect(await balance("wallet", PHONE)).toBe(0);

    await db
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(eq(schema.bookings.id, b.bookingId));
    await settleLedger();
    await settleLedger();
    expect(await balance("gift_card", GIFT)).toBe(20000);
    expect(await balance("points", PHONE)).toBe(300);
    expect(await balance("wallet", PHONE)).toBe(5000);
  });

  it("never lets credits take the payable below ₹1", async () => {
    const fx = await setup();
    await addEntry({
      kind: "wallet",
      phoneKey: pkey(PHONE),
      delta: 10_000_000,
      reason: "test",
      key: "big",
    });
    const q = await quoteOrder(order(fx.show.id));
    expect(q.breakdown.totalPaise).toBe(100);
  });

  it("ignores points and wallet when the number isn't verified on this browser", async () => {
    const fx = await setup();
    sid = "someone-else";
    const q = await quoteOrder(order(fx.show.id));
    expect(q.breakdown.credits?.map((c) => c.kind)).toEqual(["gift_card"]);
  });

  it("restores credits by the refund percentage and takes back earned points on cancel", async () => {
    const fx = await setup();
    const b = await createBooking(order(fx.show.id));
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_c" });
    const booking = await db.query.bookings.findFirst({
      where: eq(schema.bookings.id, b.bookingId),
    });
    const earned = await earnPoints(booking!);
    expect(earned).toBe(Math.floor((booking!.totalPaise * 5) / 10000));
    expect(await earnPoints(booking!)).toBe(0);
    const r = await cancelBooking({ bookingId: b.bookingId, initiatedBy: "customer", reason: "x" });
    expect(await balance("gift_card", GIFT)).toBe(20000);
    await settleLedger();
    expect(await balance("gift_card", GIFT)).toBe(20000);
    expect(await balance("points", PHONE)).toBe(300);
    expect(await balance("wallet", PHONE)).toBe(5000);
    expect(r.refundPaise + 35000).toBe(booking!.breakdown.ticketsPaise - 2 * 2000);
  });

  it("refunds into the wallet at once instead of the bank", async () => {
    const fx = await setup();
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "s",
      contact: { phone: PHONE },
    });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_w" });
    const r = await refundToWallet(b.bookingId, PHONE);
    expect(r.refundPaise).toBeGreaterThan(0);
    expect(await balance("wallet", PHONE)).toBe(5000 + r.refundPaise);
    const after = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, b.bookingId) });
    expect(after?.status).toBe("refunded");
    expect(
      await db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, b.bookingId) }),
    ).toBeUndefined();
    await expect(refundToWallet(b.bookingId, PHONE)).rejects.toMatchObject({
      code: "CANCEL_NOT_ALLOWED",
    });
  });

  it("won't refund someone else's booking", async () => {
    const fx = await setup();
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "s",
      contact: { phone: "+919999999999" },
    });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_x" });
    await expect(refundToWallet(b.bookingId, PHONE)).rejects.toMatchObject({
      code: "BOOKING_NOT_FOUND",
    });
  });
});

describe("My Max consent", () => {
  it("stores switches as care consent records and filters marketing audiences by them", async () => {
    await accountFixtures("s");
    const { consented, ensureProfile, getConsents, setConsents } =
      await import("@/lib/account/profile");
    const { hasConsent } = await import("@/lib/care/consent");
    await ensureProfile(PHONE);
    const audience = () =>
      db
        .select({ k: schema.customerProfiles.phoneKey })
        .from(schema.customerProfiles)
        .where(consented("marketing"));
    expect(await audience()).toHaveLength(0);
    await setConsents(PHONE, { offers: true });
    expect(await getConsents(PHONE)).toEqual({ offers: true, personal: false });
    expect(await hasConsent(PHONE, "marketing")).toBe(true);
    expect(await audience()).toEqual([{ k: pkey(PHONE) }]);
    await setConsents(PHONE, { offers: false });
    expect(await audience()).toHaveLength(0);
  });
});
