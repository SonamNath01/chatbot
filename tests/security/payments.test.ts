import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { holdSeats } from "@/lib/booking/holds";
import { testSignature } from "@/lib/booking/gateway";
import { resetFixtures } from "../helpers/fixtures";

const sid = "e".repeat(32);
let caller = sid;
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": caller }),
  cookies: async () => ({ get: () => undefined }),
}));

const webhook = (await import("@/app/api/webhooks/razorpay/route")).POST;
const verify = (await import("@/app/api/payments/verify/route")).POST;
const checkout = (await import("@/app/api/checkout/route")).POST;

let fx: Awaited<ReturnType<typeof resetFixtures>>;
beforeEach(async () => {
  fx = await resetFixtures();
});

async function pending() {
  await holdSeats({
    showId: fx.show.id,
    seatIds: [fx.seats[0].id, fx.seats[1].id],
    sessionId: sid,
  });
  return createBooking({ showId: fx.show.id, sessionId: sid, contact: { phone: "9876500010" } });
}

const status = async (id: string) =>
  (await db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) }))?.status;

function hook(body: unknown, opts: { secret?: string; eventId?: string; signature?: string } = {}) {
  const raw = JSON.stringify(body);
  const sig =
    opts.signature ??
    createHmac("sha256", opts.secret ?? "whsec_test")
      .update(raw)
      .digest("hex");
  return webhook(
    new Request("http://localhost/api/webhooks/razorpay", {
      method: "POST",
      body: raw,
      headers: {
        "x-razorpay-signature": sig,
        ...(opts.eventId ? { "x-razorpay-event-id": opts.eventId } : {}),
      },
    }),
  );
}

const captured = (orderId: string) => ({
  event: "payment.captured",
  payload: { payment: { entity: { id: "pay_hook_1", order_id: orderId, method: "upi" } } },
});

describe("Razorpay webhook", () => {
  it("rejects a forged or wrong-key signature and leaves the booking unpaid", async () => {
    const b = await pending();
    expect((await hook(captured(b.payment.orderId), { signature: "0".repeat(64) })).status).toBe(
      400,
    );
    expect((await hook(captured(b.payment.orderId), { secret: "attacker" })).status).toBe(400);
    expect(await status(b.bookingId)).toBe("pending");
  });

  it("rejects every webhook when no secret is configured", async () => {
    const b = await pending();
    const prev = process.env.RAZORPAY_WEBHOOK_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = "";
    try {
      expect((await hook(captured(b.payment.orderId), { secret: "" })).status).toBe(400);
    } finally {
      process.env.RAZORPAY_WEBHOOK_SECRET = prev;
    }
  });

  it("de-duplicates replays and stays idempotent across new event ids", async () => {
    const b = await pending();
    expect((await hook(captured(b.payment.orderId), { eventId: "evt_1" })).status).toBe(200);
    expect(
      await (await hook(captured(b.payment.orderId), { eventId: "evt_1" })).json(),
    ).toMatchObject({ duplicate: true });
    await Promise.all([
      hook(captured(b.payment.orderId), { eventId: "evt_2" }),
      hook(captured(b.payment.orderId), { eventId: "evt_3" }),
    ]);
    expect(await status(b.bookingId)).toBe("paid");
    expect(
      await db
        .select()
        .from(schema.bookingSeats)
        .where(eq(schema.bookingSeats.bookingId, b.bookingId)),
    ).toHaveLength(2);
  });

  it("un-claims an event that failed mid-way, so the provider's retry is applied", async () => {
    const b = await pending();
    const [row] = await db
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.id, b.bookingId));
    await db
      .update(schema.bookings)
      .set({ breakdown: {} as never })
      .where(eq(schema.bookings.id, b.bookingId));
    await expect(hook(captured(b.payment.orderId), { eventId: "evt_boom" })).rejects.toThrow();
    await db
      .update(schema.bookings)
      .set({ breakdown: row.breakdown })
      .where(eq(schema.bookings.id, b.bookingId));
    const retry = await hook(captured(b.payment.orderId), { eventId: "evt_boom" });
    expect(await retry.json()).toEqual({ ok: true });
    expect(await status(b.bookingId)).toBe("paid");
  });

  it("can't mark a captured payment as failed afterwards", async () => {
    const b = await pending();
    await hook(captured(b.payment.orderId), { eventId: "evt_ok" });
    await hook(
      {
        event: "payment.failed",
        payload: { payment: { entity: { id: "pay_x", order_id: b.payment.orderId } } },
      },
      { eventId: "evt_fail" },
    );
    const p = await db.query.payments.findFirst({
      where: eq(schema.payments.bookingId, b.bookingId),
    });
    expect(p?.status).toBe("captured");
  });
});

describe("checkout verify", () => {
  const call = (body: unknown) =>
    verify(
      new Request("http://localhost/api/payments/verify", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );

  it("refuses a bad signature", async () => {
    const b = await pending();
    const r = await call({
      razorpay_order_id: b.payment.orderId,
      razorpay_payment_id: "pay_1",
      razorpay_signature: "bad",
    });
    expect(r.status).toBe(400);
    expect(await status(b.bookingId)).toBe("pending");
  });

  it("refuses a signature minted for another payment id", async () => {
    const b = await pending();
    const r = await call({
      razorpay_order_id: b.payment.orderId,
      razorpay_payment_id: "pay_2",
      razorpay_signature: testSignature(b.payment.orderId, "pay_1"),
    });
    expect(r.status).toBe(400);
  });

  it("ignores a failure report from someone who can't pay the order", async () => {
    const b = await pending();
    const payment = () =>
      db.query.payments.findFirst({
        where: eq(schema.payments.providerOrderId, b.payment.orderId),
      });
    caller = "f".repeat(32);
    try {
      await call({ failed: true, orderId: b.payment.orderId, reason: "planted text" });
    } finally {
      caller = sid;
    }
    expect((await payment())?.failureReason ?? null).toBeNull();
    await call({ failed: true, orderId: b.payment.orderId, reason: "declined" });
    expect((await payment())?.failureReason).toBe("declined");
  });

  it("accepts the gateway's own signature exactly once", async () => {
    const b = await pending();
    const body = {
      razorpay_order_id: b.payment.orderId,
      razorpay_payment_id: "pay_1",
      razorpay_signature: testSignature(b.payment.orderId, "pay_1"),
    };
    const [x, y] = await Promise.all([call(body), call(body)]);
    const r = [await x.json(), await y.json()];
    expect(r.filter((v) => v.already === false)).toHaveLength(1);
    expect(await status(b.bookingId)).toBe("paid");
  });
});

describe("price tampering", () => {
  it("ignores client-sent amounts, discounts and inactive items", async () => {
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: sid });
    await db
      .update(schema.fnbItems)
      .set({ active: false })
      .where(eq(schema.fnbItems.id, fx.combo.id));
    const res = await checkout(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        body: JSON.stringify({
          showId: fx.show.id,
          contact: { phone: "9876500011" },
          fnb: [{ itemId: fx.combo.id, qty: 5 }],
          amountPaise: 1,
          totalPaise: 1,
          discountPaise: 999999,
          breakdown: { totalPaise: 1 },
          channel: "whatsapp",
        }),
      }),
    );
    const b = await res.json();
    expect(res.status).toBe(200);
    expect(b.breakdown.fnb).toEqual([]);
    expect(b.breakdown.discountPaise).toBe(0);
    expect(b.amountPaise).toBe(b.breakdown.totalPaise);
    expect(b.amountPaise).toBeGreaterThan(20000);
    const p = await db.query.payments.findFirst({
      where: eq(schema.payments.bookingId, b.bookingId),
    });
    expect(p?.amountPaise).toBe(b.amountPaise);
    expect(
      (await db.query.bookings.findFirst({ where: eq(schema.bookings.id, b.bookingId) }))?.channel,
    ).toBe("web");
  });

  it("enforces offer rules on the server", async () => {
    const now = Date.now();
    await db.insert(schema.offers).values({
      code: "WAONLY",
      kind: "promo",
      title: { en: "WhatsApp only", hi: "", gu: "" },
      description: { en: "", hi: "", gu: "" },
      benefit: { type: "flat", amountPaise: 10000, appliesTo: "total" },
      eligibility: { channels: ["whatsapp"] },
      validFrom: new Date(now - 86_400_000),
      validTo: new Date(now + 86_400_000),
    } as typeof schema.offers.$inferInsert);
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: sid });
    const res = await checkout(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        body: JSON.stringify({
          showId: fx.show.id,
          contact: { phone: "9876500012" },
          offerCode: "WAONLY",
        }),
      }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("OFFER_INVALID");
  });
});
