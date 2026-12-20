import { and, eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { cancelSeats, changeBooking, quoteChange } from "@/lib/booking/changes";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { getSeatMap, holdSeats } from "@/lib/booking/holds";
import { canPayOrder } from "@/lib/booking/access";
import { listLastMinuteDeals } from "@/lib/booking/events";
import { getBookingView } from "@/lib/booking/lookup";
import {
  bookingSweep,
  createSnackOrder,
  createSplitShares,
  isShareOrder,
  settleCounterPayment,
  shareToken,
} from "@/lib/booking/orders";
import { isPhoneVerified, sendBookingOtp, verifyBookingOtp } from "@/lib/booking/otp";
import { quoteOrder } from "@/lib/booking/checkout";
import { invalidateBookingSettings } from "@/lib/booking/settings";
import { putSetting } from "@/lib/settings";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

let fx: Awaited<ReturnType<typeof resetFixtures>>;
const reset = async (hoursAhead = 10) => {
  fx = await resetFixtures({ hoursAhead });
  await db.delete(schema.bookingOtps);
  invalidateBookingSettings();
};
beforeEach(() => reset());

const ids = (...labels: string[]) => labels.map((l) => fx.seats.find((s) => s.label === l)!.id);
const PHONE = "+919876543210";

async function paid(labels: string[], session = "s", phone = PHONE) {
  const r = await holdSeats({ showId: fx.show.id, seatIds: ids(...labels), sessionId: session });
  expect(r.ok).toBe(true);
  const b = await createBooking({ showId: fx.show.id, sessionId: session, contact: { phone } });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: `pay_test_${session}` });
  return b;
}

async function setBooking(value: object) {
  await putSetting("booking", value);
  invalidateBookingSettings();
}

describe("partial cancellation", () => {
  it("cancels one seat, keeps the rest, refunds with a reference", async () => {
    const b = await paid(["D1", "D2"]);
    const r = await cancelSeats({
      bookingId: b.bookingId,
      seatIds: ids("D1"),
      initiatedBy: "customer",
      reason: "x",
    });
    expect(r).toMatchObject({ partial: true, refundPaise: 30000 - 2000 });
    const view = (await getBookingView(b.bookingId))!;
    expect(view.status).toBe("paid");
    expect(view.seats.map((s) => s.label)).toEqual(["D2"]);
    expect(view.changes[0]).toMatchObject({
      kind: "partial_cancel",
      seatsOut: ["D1"],
      refundStatus: "processed",
    });
    expect(view.changes[0].reference).toMatch(/^rfnd_test_/);
    expect(
      (await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "other" })).ok,
    ).toBe(true);
  });

  it("cancelling the last seats later refunds only what is left", async () => {
    const b = await paid(["D1", "D2"]);
    await cancelSeats({
      bookingId: b.bookingId,
      seatIds: ids("D1"),
      initiatedBy: "customer",
      reason: "x",
    });
    const r = await cancelSeats({
      bookingId: b.bookingId,
      seatIds: ids("D2"),
      initiatedBy: "customer",
      reason: "x",
    });
    expect(r.partial).toBe(false);
    expect(r.refundPaise).toBe(30000 - 2000);
    expect((await getBookingView(b.bookingId))!.status).toBe("refunded");
  });
});

describe("change show or seats", () => {
  it("moves to cheaper seats and refunds the difference minus the change fee", async () => {
    const b = await paid(["D1", "D2"]);
    await holdSeats({ showId: fx.show.id, seatIds: ids("A1", "A2"), sessionId: "s" });
    const q = await quoteChange({ bookingId: b.bookingId, sessionId: "s", toShowId: fx.show.id });
    expect(q).toMatchObject({
      allowed: true,
      oldNetPaise: 60000,
      newTicketsPaise: 40000,
      feePaise: 4000,
      diffPaise: -16000,
    });
    const r = await changeBooking({
      bookingId: b.bookingId,
      sessionId: "s",
      toShowId: fx.show.id,
      initiatedBy: "customer",
    });
    expect(r).toMatchObject({ status: "changed", refundPaise: 16000 });
    const view = (await getBookingView(b.bookingId))!;
    expect(view.seats.map((s) => s.label)).toEqual(["A1", "A2"]);
    expect(view.changes[0]).toMatchObject({
      kind: "change",
      seatsOut: ["D1", "D2"],
      seatsIn: ["A1", "A2"],
    });
  });

  it("charges the difference for dearer seats and swaps only once paid", async () => {
    const b = await paid(["A1"]);
    const recliner = fx.seats.find((s) => s.category === "recliner")!;
    await holdSeats({ showId: fx.show.id, seatIds: [recliner.id], sessionId: "s" });
    const r = await changeBooking({
      bookingId: b.bookingId,
      sessionId: "s",
      toShowId: fx.show.id,
      initiatedBy: "customer",
    });
    expect(r.status).toBe("payment_required");
    if (r.status !== "payment_required") return;
    expect(r.amountPaise).toBe(50000 - 20000 + 2000);
    expect((await getBookingView(b.bookingId))!.seats[0].label).toBe("A1");
    await fulfilPayment({ orderId: r.payment.orderId, providerPaymentId: "pay_test_chg" });
    const view = (await getBookingView(b.bookingId))!;
    expect(view.seats[0].label).toBe(recliner.label);
    expect(view.totalPaise).toBe(b.amountPaise + r.amountPaise);
  });

  it("needs the same number of seats", async () => {
    const b = await paid(["D1", "D2"]);
    await holdSeats({ showId: fx.show.id, seatIds: ids("A1"), sessionId: "s" });
    expect(
      (await quoteChange({ bookingId: b.bookingId, sessionId: "s", toShowId: fx.show.id })).allowed,
    ).toBe(false);
  });
});

describe("split payment", () => {
  it("confirms the booking only when every share is paid", async () => {
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1", "D2", "D3"), sessionId: "g" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "g",
      contact: { phone: PHONE },
      payMode: "split",
    });
    const shares = await createSplitShares(b.bookingId, 3);
    expect(shares.reduce((s, x) => s + x.amountPaise, 0)).toBe(b.amountPaise);
    await fulfilPayment({ orderId: shares[0].providerOrderId, providerPaymentId: "pay_test_1" });
    await fulfilPayment({ orderId: shares[1].providerOrderId, providerPaymentId: "pay_test_2" });
    expect((await getBookingView(b.bookingId))!.status).toBe("pending");
    await fulfilPayment({ orderId: shares[2].providerOrderId, providerPaymentId: "pay_test_3" });
    expect((await getBookingView(b.bookingId))!.status).toBe("paid");
  });

  it("lets a friend pay only their own share with its link", async () => {
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1", "D2"), sessionId: "g" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "g",
      contact: { phone: PHONE },
      payMode: "split",
    });
    const [one, two] = await createSplitShares(b.bookingId, 2);
    expect(await isShareOrder(one.providerOrderId)).toBe(true);
    expect(await isShareOrder(b.payment.orderId)).toBe(false);
    expect((await canPayOrder(one.providerOrderId, shareToken(one.id))).allowed).toBe(true);
    expect((await canPayOrder(one.providerOrderId, shareToken(two.id))).allowed).toBe(false);
    expect((await canPayOrder(one.providerOrderId, null)).allowed).toBe(false);
  });

  it("refunds paid shares when the group never completes", async () => {
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1", "D2"), sessionId: "g" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "g",
      contact: { phone: PHONE },
      payMode: "split",
    });
    const shares = await createSplitShares(b.bookingId, 2);
    await fulfilPayment({ orderId: shares[0].providerOrderId, providerPaymentId: "pay_test_1" });
    await db
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(eq(schema.bookings.id, b.bookingId));
    expect((await bookingSweep()).splitRefunds).toBe(1);
    const [row] = await db
      .select()
      .from(schema.bookingOrders)
      .where(eq(schema.bookingOrders.id, shares[0].id));
    expect(row.status).toBe("refunded");
  });

  it("refunds paid shares and voids the rest when the organiser pays in full", async () => {
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1", "D2", "D3"), sessionId: "g" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "g",
      contact: { phone: PHONE },
      payMode: "split",
    });
    const shares = await createSplitShares(b.bookingId, 3);
    await fulfilPayment({ orderId: shares[0].providerOrderId, providerPaymentId: "pay_test_1" });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_full" });
    expect((await getBookingView(b.bookingId))!.status).toBe("paid");
    expect((await bookingSweep()).splitRefunds).toBe(1);
    const rows = await db
      .select()
      .from(schema.bookingOrders)
      .where(eq(schema.bookingOrders.bookingId, b.bookingId));
    expect(rows.map((r) => r.status).sort()).toEqual(["refunded", "void", "void"]);
    expect((await bookingSweep()).splitRefunds).toBe(0);
  });
});

describe("pay at counter", () => {
  it("reserves with a short hold and confirms when the box office takes cash", async () => {
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "c" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "c",
      contact: { phone: PHONE },
      payMode: "counter",
    });
    expect(b.payment.provider).toBe("counter");
    expect(new Date(b.expiresAt).getTime() - Date.now()).toBeGreaterThan(25 * 60_000);
    expect((await settleCounterPayment(b.bookingId)).status).toBe("fulfilled");
    expect((await getBookingView(b.bookingId))!.payment?.method).toBe("cash");
  });

  it("is off when the setting says so", async () => {
    await setBooking({ payAtCounter: { enabled: false } });
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "c" });
    await expect(
      createBooking({
        showId: fx.show.id,
        sessionId: "c",
        contact: { phone: PHONE },
        payMode: "counter",
      }),
    ).rejects.toMatchObject({ code: "PAYMENT_INVALID" });
  });
});

describe("interval snacks", () => {
  it("orders snacks for the interval and marks them paid", async () => {
    const b = await paid(["D1"]);
    const o = await createSnackOrder({
      bookingId: b.bookingId,
      items: [{ itemId: fx.combo.id, qty: 2 }],
    });
    expect(o.amountPaise).toBe(84000);
    await fulfilPayment({ orderId: o.payment.orderId, providerPaymentId: "pay_test_snk" });
    const view = (await getBookingView(b.bookingId))!;
    expect(view.orders[0]).toMatchObject({ kind: "snacks", status: "paid" });
    expect(view.status).toBe("paid");
  });

  it("closes once the interval is near", async () => {
    await reset(-1.1);
    await db.insert(schema.bookings).values({
      code: "IVSNACK1",
      serial: "x",
      showId: fx.show.id,
      sessionId: "s",
      status: "paid",
      seatCount: 1,
      breakdown: {
        seats: [],
        ticketsPaise: 0,
        fnb: [],
        fnbPaise: 0,
        discountPaise: 0,
        offer: null,
        convenienceFeePaise: 0,
        convenienceGstPaise: 0,
        includedGstPaise: 0,
        totalPaise: 0,
      },
      totalPaise: 0,
    });
    const [bk] = await db
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.code, "IVSNACK1"));
    await expect(
      createSnackOrder({ bookingId: bk.id, items: [{ itemId: fx.combo.id, qty: 1 }] }),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });
  });
});

describe("cinema-cancelled shows", () => {
  it("refunds everything including the fee", async () => {
    const b = await paid(["D1", "D2"]);
    await db
      .update(schema.shows)
      .set({ status: "cancelled" })
      .where(eq(schema.shows.id, fx.show.id));
    expect((await bookingSweep()).cancelledShowRefunds).toBe(1);
    const view = (await getBookingView(b.bookingId))!;
    expect(view.status).toBe("refunded");
    expect(view.refund?.amountPaise).toBe(b.amountPaise);
  });
});

describe("fraud limits", () => {
  it("caps seats per booking from settings", async () => {
    await setBooking({ maxSeatsPerBooking: 2 });
    const r = await holdSeats({
      showId: fx.show.id,
      seatIds: ids("D1", "D2", "D3"),
      sessionId: "f",
    });
    expect(r).toMatchObject({ ok: false, code: "TOO_MANY_SEATS" });
    expect((await getSeatMap(fx.show.id)).maxSeats).toBe(2);
  });

  it("caps bookings per mobile per hour", async () => {
    await setBooking({ limits: { bookingsPerHourPerMobile: 1 } });
    await paid(["D1"], "a");
    await holdSeats({ showId: fx.show.id, seatIds: ids("D2"), sessionId: "b" });
    await expect(
      createBooking({ showId: fx.show.id, sessionId: "b", contact: { phone: PHONE } }),
    ).rejects.toMatchObject({ code: "LIMIT_REACHED" });
  });

  it("caps coupon use per mobile", async () => {
    await setBooking({ limits: { couponUsesPerMobilePer30Days: 0 } });
    await db.insert(schema.offers).values({
      code: "FLAT50",
      kind: "promo",
      title: { en: "x", hi: "x", gu: "x" },
      description: { en: "x", hi: "x", gu: "x" },
      benefit: { type: "flat", amountPaise: 5000, appliesTo: "tickets" },
      validFrom: new Date(0),
      validTo: new Date(Date.now() + 86400_000),
    });
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "q" });
    const q = await quoteOrder({
      showId: fx.show.id,
      sessionId: "q",
      offerCode: "FLAT50",
      contact: { phone: PHONE },
    });
    expect(q.offerError?.code).toBe("mobile_limit");
  });

  it("checks corporate codes against the work email domain", async () => {
    await db.insert(schema.offers).values({
      code: "ACMEMAX",
      kind: "promo",
      title: { en: "x", hi: "x", gu: "x" },
      description: { en: "x", hi: "x", gu: "x" },
      benefit: { type: "percent", percent: 10, appliesTo: "tickets" },
      eligibility: { emailDomains: ["acme.in"] },
      validFrom: new Date(0),
      validTo: new Date(Date.now() + 86400_000),
    });
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "q" });
    const bad = await quoteOrder({
      showId: fx.show.id,
      sessionId: "q",
      offerCode: "ACMEMAX",
      contact: { email: "me@gmail.com" },
    });
    expect(bad.offerError?.code).toBe("email_domain");
    const good = await quoteOrder({
      showId: fx.show.id,
      sessionId: "q",
      offerCode: "ACMEMAX",
      contact: { email: "me@acme.in" },
    });
    expect(good.breakdown.discountPaise).toBe(3000);
  });
});

describe("deals and taxes from settings", () => {
  it("applies the last-minute deal to seat prices and the quote", async () => {
    await reset(1);
    await setBooking({ lastMinute: { enabled: true, minutesBefore: 120, percent: 20 } });
    const map = await getSeatMap(fx.show.id);
    expect(map.deal).toEqual({ kind: "last_minute", percent: 20 });
    expect(map.seats.find((s) => s.label === "D1")!.pricePaise).toBe(24000);
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "d" });
    const q = await quoteOrder({ showId: fx.show.id, sessionId: "d" });
    expect(q.breakdown.deal).toMatchObject({ kind: "last_minute", savedPaise: 6000 });
  });

  it("lists last-minute deals only when switched on", async () => {
    await reset(1);
    expect((await listLastMinuteDeals()).cards).toEqual([]);
    await setBooking({ lastMinute: { enabled: true, minutesBefore: 120, percent: 20 } });
    const { cards } = await listLastMinuteDeals();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ showId: fx.show.id, percent: 20, fromPaise: 16000 });
  });

  it("charges the convenience fee from settings", async () => {
    await setBooking({ taxes: { convenienceFeePerTicketPaise: 1000 } });
    await holdSeats({ showId: fx.show.id, seatIds: ids("D1"), sessionId: "t" });
    const q = await quoteOrder({ showId: fx.show.id, sessionId: "t" });
    expect(q.breakdown.convenienceFeePaise).toBe(1000);
    expect(q.breakdown.convenienceGstPaise).toBe(180);
  });
});

describe("mobile OTP", () => {
  it("verifies a number for this session only, with hashed expiring codes", async () => {
    const sent = await sendBookingOtp(PHONE, "sess");
    expect(sent.via).toBe("dev");
    const [row] = await db
      .select()
      .from(schema.bookingOtps)
      .where(and(eq(schema.bookingOtps.phone, PHONE), isNull(schema.bookingOtps.verifiedAt)));
    expect(row.codeHash).not.toContain(sent.devCode!);
    expect(await verifyBookingOtp(PHONE, "sess", "000000")).toBe("wrong");
    expect(await verifyBookingOtp(PHONE, "sess", sent.devCode!)).toBe("ok");
    expect(await isPhoneVerified(PHONE, "sess")).toBe(true);
    expect(await isPhoneVerified(PHONE, "other")).toBe(false);
  });

  it("locks the code after five wrong tries", async () => {
    const sent = await sendBookingOtp(PHONE, "sess");
    for (let i = 0; i < 5; i++) await verifyBookingOtp(PHONE, "sess", "111111");
    expect(await verifyBookingOtp(PHONE, "sess", sent.devCode!)).toBe("expired");
  });
});
