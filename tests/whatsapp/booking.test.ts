import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { setLLMForTesting } from "@/lib/ai/gemini";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { readThread } from "@/lib/whatsapp/outbound";
import type { WABody } from "@/lib/whatsapp/payloads";
import { processWebhook } from "@/lib/whatsapp/pipeline";
import { simEnvelope, type SimSend } from "@/lib/whatsapp/simulator";
import { resetFixtures } from "../helpers/fixtures";

const phone = "919000054321";
let n = 0;
const send = (message: SimSend["message"]) =>
  processWebhook(simEnvelope({ phone, message }, `wamid.book${++n}`), { simulated: true });
let seen = 0;
async function next() {
  const rows = (await readThread(phone)).filter(
    (r) => r.dir === "out" && !(r.payload as { status?: string }).status,
  );
  const fresh = rows.slice(seen).map((r) => r.payload as WABody);
  seen = rows.length;
  return fresh;
}
const describeMsg = (m: WABody) =>
  m.type === "interactive"
    ? `${m.interactive.type}: ${m.interactive.body.text.slice(0, 80)}`
    : m.type === "text"
      ? `text: ${m.text.body.slice(0, 80)}`
      : m.type;

describe("WhatsApp booking, end to end (LLM down, guided flows)", () => {
  beforeAll(() => setLLMForTesting(null));
  afterAll(() => setLLMForTesting(undefined));

  it("books, pays through the payment link and receives the e-ticket image", async () => {
    await resetFixtures({ hoursAhead: 30 });
    await send({ kind: "text", text: "I want to book 2 tickets" });
    const log: string[] = [];
    let payUrl: string | null = null;
    for (let step = 0; step < 12 && !payUrl; step++) {
      const msgs = await next();
      log.push(...msgs.map(describeMsg));
      for (const m of msgs)
        if (
          m.type === "interactive" &&
          m.interactive.type === "cta_url" &&
          m.interactive.action.parameters.url.includes("/pay/")
        )
          payUrl = m.interactive.action.parameters.url;
      if (payUrl) break;
      const last = msgs.find((m) => m.type === "interactive" && m.interactive.type !== "cta_url");
      if (!last || last.type !== "interactive") throw new Error(`Stuck:\n${log.join("\n")}`);
      const i = last.interactive;
      if (i.type === "list") {
        const rows = i.action.sections.flatMap((s) => s.rows);
        const row = rows.find((r) => /prime|cat prime/i.test(r.id)) ?? rows[0];
        await send({ kind: "reply", id: row.id, title: row.title, via: "list" });
      } else if (i.type === "button") {
        const bs = i.action.buttons;
        const b =
          bs.find((x) => /confirm_payment|\/hold|hold_seats|\/pay/.test(x.reply.id)) ?? bs[0];
        await send({ kind: "reply", id: b.reply.id, title: b.reply.title, via: "button" });
      }
    }
    expect(payUrl, log.join("\n")).toBeTruthy();

    const payment = await db.query.payments.findFirst({
      where: eq(schema.payments.paymentLinkUrl, payUrl!),
    });
    const booking = await db.query.bookings.findFirst({
      where: eq(schema.bookings.id, payment!.bookingId),
    });
    expect(booking).toMatchObject({
      channel: "whatsapp",
      contactPhone: `+${phone}`,
      status: "pending",
    });
    expect(
      (
        await fulfilPayment({
          orderId: payment!.providerOrderId,
          providerPaymentId: "pay_test_wa",
          method: "payment_link",
        })
      ).status,
    ).toBe("fulfilled");

    let ticket: WABody | undefined;
    for (let i = 0; i < 40 && !ticket; i++) {
      await new Promise((r) => setTimeout(r, 100));
      ticket = (await next()).find((m) => m.type === "image");
    }
    expect(ticket?.type === "image" && ticket.image.link).toContain(
      `/api/whatsapp/ticket/${booking!.id}?t=`,
    );
    expect(ticket?.type === "image" && ticket.image.caption).toContain(booking!.code);
  });
});
