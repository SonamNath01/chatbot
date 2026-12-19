import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { createPaymentLink } from "@/lib/booking/gateway";
import { signBookingAccess } from "@/lib/booking/tickets";
import { setHandoffOutbound } from "@/lib/bot/handoff";
import type { ChatStreamEvent, Language } from "@/lib/types";
import { sendMessage, waConfigured } from "./client";
import { maskPhone } from "./inbound";
import {
  envelope,
  staffReplyTemplate,
  text,
  type MapOptions,
  type WABody,
  type WAMessage,
} from "./payloads";

export const SIM_SOURCE = "wa-sim";
const WINDOW_MS = 24 * 3600_000;

export const appUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const digitsOf = (phone: string) => phone.replace(/\D/g, "");

export const links: NonNullable<MapOptions["links"]> = {
  ticketImage: (id) =>
    `${appUrl()}/api/whatsapp/ticket/${id}?t=${signBookingAccess(id, 7 * 86400)}`,
  booking: (id, locale) => `${appUrl()}/${locale}/bookings/${id}?t=${signBookingAccess(id)}`,
};

type Conversation = typeof schema.conversations.$inferSelect;

export const isSimulated = (c: Pick<Conversation, "context"> | null | undefined) =>
  !!(c?.context as { simulated?: boolean } | undefined)?.simulated;

/** Inside Meta's 24-hour customer-service window, free-form messages are allowed; outside it only templates. */
export const inWindow = (
  c: Pick<Conversation, "lastUserMessageAt"> | null | undefined,
  now = Date.now(),
) => !!c?.lastUserMessageAt && now - c.lastUserMessageAt.getTime() < WINDOW_MS;

export const findWaConversation = (phone: string) =>
  db.query.conversations.findFirst({
    where: and(
      eq(schema.conversations.channel, "whatsapp"),
      eq(schema.conversations.externalId, digitsOf(phone)),
    ),
  });

/** Simulator traffic lives in webhook_events (source "wa-sim", type "in:<phone>" | "out:<phone>"). */
export async function capture(phone: string, dir: "in" | "out", payload: object) {
  await db
    .insert(schema.webhookEvents)
    .values({
      id: `wasim_${randomUUID()}`,
      source: SIM_SOURCE,
      type: `${dir}:${digitsOf(phone)}`,
      payload: payload as never,
    });
}

export async function readThread(phone: string, after?: Date) {
  const d = digitsOf(phone);
  const rows = await db
    .select()
    .from(schema.webhookEvents)
    .where(
      and(
        eq(schema.webhookEvents.source, SIM_SOURCE),
        inArray(schema.webhookEvents.type, [`in:${d}`, `out:${d}`]),
        after ? gt(schema.webhookEvents.receivedAt, after) : undefined,
      ),
    )
    .orderBy(asc(schema.webhookEvents.receivedAt))
    .limit(500);
  return rows.map((r) => ({
    id: r.id,
    dir: r.type.startsWith("in:") ? ("in" as const) : ("out" as const),
    at: r.receivedAt.toISOString(),
    payload: r.payload,
  }));
}

/** Sends in order. Simulated conversations are captured instead of hitting the Graph API. */
export async function deliver(phone: string, messages: WAMessage[], simulated: boolean) {
  const to = digitsOf(phone);
  for (const m of messages) {
    const body: WABody = envelope(to, m);
    if (simulated) await capture(to, "out", body);
    else
      await sendMessage(body).catch((e: Error) => {
        console.error("[whatsapp] send failed", maskPhone(to), m.type, e.message);
      });
  }
}

/** WhatsApp has no in-chat checkout: each payment card gets a Razorpay payment link (stored on the payment row). */
export async function withPaymentLinks(
  events: ChatStreamEvent[],
  phone: string,
): Promise<ChatStreamEvent[]> {
  return Promise.all(
    events.map(async (e) => {
      if (e.type !== "card" || e.card.kind !== "payment" || e.card.paymentLinkUrl) return e;
      const card = e.card;
      const payment = await db.query.payments.findFirst({
        where: eq(schema.payments.providerOrderId, card.orderId),
      });
      if (!payment) return e;
      if (payment.paymentLinkUrl)
        return { ...e, card: { ...card, paymentLinkUrl: payment.paymentLinkUrl } };
      const booking = await db.query.bookings.findFirst({
        where: eq(schema.bookings.id, payment.bookingId),
      });
      if (!booking) return e;
      const expireBy = new Date(
        Math.max(booking.expiresAt?.getTime() ?? 0, Date.now() + 16 * 60_000),
      );
      const link = await createPaymentLink({
        amountPaise: payment.amountPaise,
        reference: `${booking.code}-${Date.now().toString(36)}`,
        description: `Interval tickets ${booking.code}`,
        contact: `+${digitsOf(phone)}`,
        email: booking.contactEmail,
        callbackUrl: `${appUrl()}/api/payments/link-callback`,
        expireBy,
        notes: { bookingId: booking.id, code: booking.code },
      });
      await db
        .update(schema.payments)
        .set({ paymentLinkId: link.id, paymentLinkUrl: link.url })
        .where(eq(schema.payments.id, payment.id));
      return { ...e, card: { ...card, paymentLinkUrl: link.url } };
    }),
  );
}

/** Staff replies and hand-off notices from the inbox reach WhatsApp users here. */
setHandoffOutbound(async (conversationId, message) => {
  const conv = await db.query.conversations.findFirst({
    where: eq(schema.conversations.id, conversationId),
  });
  if (!conv?.externalId) return;
  const simulated = isSimulated(conv);
  if (!simulated && !waConfigured()) return;
  const [who, ...rest] = message.split(": ");
  const msgs = inWindow(conv)
    ? text(message)
    : [
        staffReplyTemplate(
          conv.language as Language,
          rest.length ? who : "Interval Box Office",
          rest.length ? rest.join(": ") : message,
        ),
      ];
  await deliver(conv.externalId, msgs, simulated);
});
