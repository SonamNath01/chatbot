import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { holdSeats } from "@/lib/booking/holds";
import { getBookingView } from "@/lib/booking/lookup";
import { sendTicketOnWhatsApp } from "@/lib/whatsapp/notify";
import { inWindow, readThread, withPaymentLinks } from "@/lib/whatsapp/outbound";
import { processWebhook } from "@/lib/whatsapp/pipeline";
import { simEnvelope } from "@/lib/whatsapp/simulator";
import { resetFixtures } from "../helpers/fixtures";

const phone = "919000012345";
const say = (text: string, id: string) =>
  simEnvelope({ phone, message: { kind: "text", text } }, id);

describe("whatsapp pipeline", () => {
  beforeEach(async () => {
    await resetFixtures();
  });

  it("processes a message id once, even when Meta redelivers it", async () => {
    await processWebhook(say("hi", "wamid.dup"), { simulated: true });
    const first = await readThread(phone);
    expect(first.filter((r) => r.dir === "out").length).toBeGreaterThan(0);
    await processWebhook(say("hi", "wamid.dup"), { simulated: true });
    await Promise.all([
      processWebhook(say("hi", "wamid.dup2"), { simulated: true }),
      processWebhook(say("hi", "wamid.dup2"), { simulated: true }),
    ]);
    const seen = await db
      .select()
      .from(schema.webhookEvents)
      .where(eq(schema.webhookEvents.source, "whatsapp"));
    expect(seen.map((s) => s.id).sort()).toEqual(["wa:wamid.dup", "wa:wamid.dup2"]);
    const reads = (await readThread(phone)).filter(
      (r) => (r.payload as { status?: string }).status === "read",
    );
    expect(reads).toHaveLength(2);
  });

  it("opens the 24h window and marks the conversation as simulated", async () => {
    await processWebhook(say("hello", "wamid.w1"), { simulated: true });
    const conv = await db.query.conversations.findFirst({
      where: eq(schema.conversations.externalId, phone),
    });
    expect(conv?.channel).toBe("whatsapp");
    expect((conv?.context as { simulated?: boolean }).simulated).toBe(true);
    expect(inWindow(conv)).toBe(true);
    expect(inWindow({ lastUserMessageAt: new Date(Date.now() - 25 * 3600_000) })).toBe(false);
    expect(inWindow({ lastUserMessageAt: null })).toBe(false);
  });

  it("never captures or sends for real numbers when WhatsApp is not configured", async () => {
    await processWebhook(
      simEnvelope({ phone: "919876543210", message: { kind: "text", text: "hi" } }, "wamid.real"),
    );
    expect(await readThread("919876543210")).toEqual([]);
  });

  it("sends the e-ticket as an image inside the window and as a template outside it", async () => {
    const fx = await resetFixtures();
    await processWebhook(say("hi", "wamid.t1"), { simulated: true });
    const ids = fx.seats
      .filter((s) => s.category === "prime")
      .slice(0, 2)
      .map((s) => s.id);
    await holdSeats({ showId: fx.show.id, seatIds: ids, sessionId: `wa:${phone}` });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: `wa:${phone}`,
      contact: { phone: `+${phone}` },
      channel: "whatsapp",
    });
    const view = (await getBookingView(b.bookingId))!;

    const before = (await readThread(phone)).length;
    expect(await sendTicketOnWhatsApp(view)).toBe(true);
    const inside = (await readThread(phone))
      .slice(before)
      .map((r) => r.payload as { type: string; image?: { link: string } });
    expect(inside.map((p) => p.type)).toEqual(["text", "image", "interactive"]);
    expect(inside[1].image?.link).toContain(`/api/whatsapp/ticket/${b.bookingId}?t=`);

    await db
      .update(schema.conversations)
      .set({ lastUserMessageAt: new Date(Date.now() - 30 * 3600_000) })
      .where(eq(schema.conversations.externalId, phone));
    const mid = (await readThread(phone)).length;
    await sendTicketOnWhatsApp(view);
    const outside = (await readThread(phone))
      .slice(mid)
      .map((r) => r.payload as { type: string; template?: { name: string } });
    expect(outside).toHaveLength(1);
    expect(outside[0].template?.name).toBe("interval_eticket");
  });

  it("attaches a payment link to payment cards once and stores it on the payment", async () => {
    const fx = await resetFixtures();
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "s1" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "s1",
      contact: { phone: `+${phone}` },
    });
    const card = {
      kind: "payment" as const,
      bookingId: b.bookingId,
      amountPaise: b.amountPaise,
      orderId: b.payment.orderId,
      provider: "test" as const,
    };
    const [e] = await withPaymentLinks([{ type: "card", card }], phone);
    const url = e.type === "card" && e.card.kind === "payment" ? e.card.paymentLinkUrl : null;
    expect(url).toMatch(/\/pay\/test\//);
    const [again] = await withPaymentLinks([{ type: "card", card }], phone);
    expect(
      again.type === "card" && again.card.kind === "payment" && again.card.paymentLinkUrl,
    ).toBe(url);
    const p = await db.query.payments.findFirst({
      where: eq(schema.payments.providerOrderId, b.payment.orderId),
    });
    expect(p?.paymentLinkUrl).toBe(url);
  });
});
