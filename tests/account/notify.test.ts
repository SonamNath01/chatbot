import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": "s" }),
  cookies: async () => ({ get: () => undefined }),
}));
const later = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => void later.push(Promise.resolve(fn())),
}));

const { createBooking } = await import("@/lib/booking/checkout");
const { fulfilPayment } = await import("@/lib/booking/fulfil");
const { holdSeats } = await import("@/lib/booking/holds");
const { alertShowChange } = await import("@/lib/notify/account");
const { joinWaitlist, sweepWaitlist } = await import("@/lib/account/bookings");
const { completeOrder, startOrder } = await import("@/lib/account/orders");
const { balance } = await import("@/lib/account/ledger");
const { accountReply } = await import("@/lib/whatsapp/account");
const { signSha256 } = await import("@/lib/account/signature");
const { POST: pos } = await import("@/app/api/webhooks/pos/route");
const { sweepSiteAlerts } = await import("@/lib/account/site-alerts");
const { accountFixtures, PHONE } = await import("./helpers");

const kinds = async (kind: string) =>
  (await db.select().from(schema.notifications)).filter((n) => n.kind === kind);

async function paidBooking() {
  const fx = await accountFixtures("s");
  const seatIds = fx.seats.slice(0, 2).map((s) => s.id);
  await holdSeats({ showId: fx.show.id, seatIds, sessionId: "s" });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: "s",
    contact: { phone: PHONE },
    payMode: "online",
  });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_n" });
  return { fx, b };
}

describe("account notifications", () => {
  beforeEach(() => {
    process.env.RATE_LIMIT_DISABLED = "1";
    process.env.POS_WEBHOOK_SECRET = "pos-secret";
  });

  it("alerts ticket holders once per distinct show change", async () => {
    const { fx } = await paidBooking();
    await db
      .update(schema.shows)
      .set({ startsAt: new Date(fx.show.startsAt.getTime() + 30 * 60_000) })
      .where(eq(schema.shows.id, fx.show.id));
    await alertShowChange(fx.show.id);
    await alertShowChange(fx.show.id);
    const sent = await kinds("show_change");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).not.toContain("9876543210");
  });

  it("POS webhook checks the signature, applies the change and ignores repeats", async () => {
    const { fx } = await paidBooking();
    const body = JSON.stringify({
      eventId: "e1",
      showId: fx.show.id,
      startsAt: new Date(fx.show.startsAt.getTime() + 15 * 60_000).toISOString(),
    });
    const req = (sig: string) =>
      new Request("http://x/api/webhooks/pos", {
        method: "POST",
        body,
        headers: { "x-pos-signature": sig },
      });
    expect((await pos(req("sha256=00"))).status).toBe(401);
    expect((await pos(req(signSha256(body, "pos-secret")))).status).toBe(200);
    const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, fx.show.id) });
    await Promise.all(later);
    expect(show!.startsAt.getTime()).toBe(fx.show.startsAt.getTime() + 15 * 60_000);
    expect(await (await pos(req(signSha256(body, "pos-secret")))).json()).toMatchObject({
      duplicate: true,
    });
    expect(await kinds("show_change")).toHaveLength(1);
  });

  it("messages the waitlist when seats are free, once", async () => {
    const fx = await accountFixtures("s");
    const block = (blocked: boolean) =>
      db.update(schema.seats).set({ blocked }).where(eq(schema.seats.screenId, fx.show.screenId));
    await expect(joinWaitlist(PHONE, fx.show.id, 2)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
    await block(true);
    await joinWaitlist(PHONE, fx.show.id, 2);
    await block(false);
    await sweepWaitlist(fx.show.id);
    await sweepWaitlist(fx.show.id);
    expect(await kinds("waitlist")).toHaveLength(1);
    const w = await db.query.waitlist.findFirst();
    expect(w?.notifiedAt).not.toBeNull();
    await block(true);
    await joinWaitlist(PHONE, fx.show.id, 2);
    await block(false);
    await sweepWaitlist(fx.show.id);
    expect(await kinds("waitlist")).toHaveLength(2);
  });

  it("issues a paid gift card exactly once and answers its balance on WhatsApp", async () => {
    await accountFixtures("s");
    const o = await startOrder(PHONE, "gift_card", {
      amountPaise: 50000,
      toPhone: "+919800000001",
      toName: "Asha",
      language: "en",
    });
    await completeOrder(o.orderId, "pay_1");
    expect(await completeOrder(o.orderId, "pay_1")).toMatchObject({ already: true });
    const cards = await db.select().from(schema.giftCards);
    expect(cards).toHaveLength(1);
    expect(await balance("gift_card", cards[0].code)).toBe(50000);
    const outbox = JSON.stringify(await db.select().from(schema.notifications));
    expect(outbox).toContain(cards[0].code.slice(-4));
    expect(outbox).not.toContain(cards[0].code);

    const [conv] = await db
      .insert(schema.conversations)
      .values({ channel: "whatsapp", externalId: "919800000001", sessionId: "wa:x", context: {} })
      .returning();
    const reply = await accountReply(
      { id: "m1", from: "919800000001", at: new Date(), kind: "text", text: cards[0].code },
      conv,
    );
    expect(JSON.stringify(reply)).toContain("500");
  });

  it("sends site's bookings-open sign-ups once, only with consent", async () => {
    const fx = await accountFixtures("s");
    await db.delete(schema.siteAlerts);
    await db.insert(schema.siteAlerts).values([
      {
        kind: "bookings_open",
        filmId: fx.film.id,
        mobile: PHONE,
        consent: true,
        consentText: "Tell me when bookings open.",
      },
      {
        kind: "bookings_open",
        filmId: fx.film.id,
        mobile: "+919800000002",
        consent: false,
        consentText: "x",
      },
    ]);
    expect(await sweepSiteAlerts()).toBe(1);
    expect(await sweepSiteAlerts()).toBe(0);
    expect(await kinds("bookings_open")).toHaveLength(1);
  });
});
