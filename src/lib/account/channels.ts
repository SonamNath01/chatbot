import "server-only";
import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { runTurn } from "@/lib/bot/engine";
import { blindIndex } from "@/lib/fieldcrypt";
import { safeEqual } from "@/lib/booking/tickets";

export type SocialChannel = "instagram" | "rcs";

/** Google RBM signs with `X-Goog-Signature`: base64 HMAC-SHA512 of the raw body keyed by the client token. */
export function verifyRbm(raw: string, header: string | null, secret: string | undefined) {
  if (!secret || !header) return false;
  return safeEqual(header, createHmac("sha512", secret).update(raw).digest("base64"));
}

/** De-duplicates an inbound message id; false when it was already handled. */
export async function firstSeen(channel: SocialChannel, id: string) {
  const rows = await db
    .insert(schema.webhookEvents)
    .values({ id: `${channel}:${id}`.slice(0, 250), source: channel, type: "message", payload: {} })
    .onConflictDoNothing()
    .returning({ id: schema.webhookEvents.id });
  return rows.length > 0;
}

/**
 * Runs one bot turn for an Instagram or RCS sender through the same engine the web widget and
 * WhatsApp use. The sender id is hashed into the session so no handle or number is stored in clear.
 * Replies go to the dev sink (`webhook_events`, source `<channel>-out`) until the channel is approved.
 */
export async function socialTurn(channel: SocialChannel, senderId: string, message: string) {
  const sessionId = `${channel}:${blindIndex(senderId)}`;
  const conv = await db.query.conversations.findFirst({
    where: and(
      eq(schema.conversations.channel, "web"),
      eq(schema.conversations.sessionId, sessionId),
    ),
  });
  let reply = "";
  const choices: string[] = [];
  for await (const e of runTurn({
    channel: "web",
    conversationId: conv?.id,
    sessionId,
    message: message.slice(0, 1000),
  })) {
    if (e.type === "token") reply += e.text;
    if (e.type === "quick_replies") choices.push(...e.replies.map((r) => r.label));
  }
  const out = { to: sessionId, text: reply.trim(), choices: choices.slice(0, 11) };
  await db.insert(schema.webhookEvents).values({
    id: `${channel}-out:${crypto.randomUUID()}`,
    source: `${channel}-out`,
    type: "message",
    payload: out,
  });
  return out;
}
