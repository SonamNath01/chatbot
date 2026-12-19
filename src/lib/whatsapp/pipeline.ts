import "server-only";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSeatMap } from "@/lib/booking/holds";
import { runTurn, type TurnInput } from "@/lib/bot/engine";
import type { ChatStreamEvent, Language } from "@/lib/types";
import { transcribeAudio } from "@/lib/voice/server";
import { accountReply } from "./account";
import { downloadMedia, markRead } from "./client";
import { extractMessages, maskPhone, type Inbound } from "./inbound";
import { appUrl, capture, deliver, links } from "./outbound";
import { copyFor, decodeReplyId, text, toWhatsApp } from "./payloads";

/** Records the message id; false when Meta (or the simulator) already delivered it. */
export async function firstSeen(messageId: string) {
  const rows = await db
    .insert(schema.webhookEvents)
    .values({
      id: `wa:${messageId}`.slice(0, 250),
      source: "whatsapp",
      type: "message",
      payload: {},
    })
    .onConflictDoNothing()
    .returning({ id: schema.webhookEvents.id });
  return rows.length > 0;
}

/** Finds or creates the sender's conversation and opens the 24h window. */
export async function touchConversation(m: Pick<Inbound, "from" | "name">, simulated: boolean) {
  const now = new Date();
  const [c] = await db
    .insert(schema.conversations)
    .values({
      channel: "whatsapp",
      externalId: m.from,
      sessionId: `wa:${m.from}`,
      lastUserMessageAt: now,
      context: {
        turn: 0,
        contact: { phone: `+${m.from}`, name: m.name ?? null },
        ...(simulated ? { simulated: true } : {}),
      },
    })
    .onConflictDoUpdate({
      target: [schema.conversations.channel, schema.conversations.externalId],
      set: {
        lastUserMessageAt: now,
        ...(simulated
          ? { context: sql`${schema.conversations.context} || '{"simulated":true}'::jsonb` }
          : {}),
      },
    })
    .returning();
  return c;
}

type TurnFields = Pick<TurnInput, "message" | "display" | "action" | "language" | "viaVoice">;

async function toTurn(m: Inbound, language: Language): Promise<TurnFields | string> {
  const t = copyFor(language);
  if (m.kind === "text") return { message: m.text };
  if (m.kind === "reply") {
    const d = decodeReplyId(m.replyId, m.title);
    const p = d.action?.payload;
    if (
      d.action?.type === "hold_seats" &&
      p &&
      typeof p.showId === "string" &&
      Array.isArray(p.labels) &&
      !p.seatIds
    ) {
      const map = await getSeatMap(p.showId).catch(() => null);
      const wanted = new Set(p.labels.map(String));
      const seatIds = map?.seats.filter((s) => wanted.has(s.label)).map((s) => s.id) ?? [];
      d.action = {
        type: "hold_seats",
        payload: { showId: p.showId, seatIds, labels: [...wanted] },
      };
    }
    return { ...d, display: m.title };
  }
  if (m.kind === "audio") {
    try {
      const media = await downloadMedia(m.mediaId);
      const r = await transcribeAudio(media.bytes, media.mime, language);
      return r.text ? { message: r.text, language: r.language, viaVoice: true } : t.voiceFailed;
    } catch {
      return t.voiceFailed;
    }
  }
  return t.unsupported;
}

export async function handleMessage(m: Inbound, simulated: boolean) {
  if (!(await firstSeen(m.id))) return;
  const conv = await touchConversation(m, simulated);
  if (simulated)
    await capture(m.from, "out", {
      messaging_product: "whatsapp",
      status: "read",
      message_id: m.id,
    });
  else markRead(m.id).catch(() => {});

  const own = await accountReply(m, conv);
  if (own) return deliver(m.from, own, simulated);

  const turn = await toTurn(m, conv.language);
  if (typeof turn === "string") return deliver(m.from, text(turn), simulated);

  const events: ChatStreamEvent[] = [];
  for await (const e of runTurn({
    channel: "whatsapp",
    conversationId: conv.id,
    waPhone: m.from,
    ...turn,
  }))
    events.push(e);
  await deliver(m.from, toWhatsApp(events, { baseUrl: appUrl(), links }), simulated);
}

/** The whole webhook pipeline after signature verification. Messages from one sender run in order. */
export async function processWebhook(body: unknown, opts: { simulated?: boolean } = {}) {
  for (const m of extractMessages(body))
    await handleMessage(m, !!opts.simulated).catch((e: Error) => {
      console.error("[whatsapp] turn failed", maskPhone(m.from), e.message);
      return deliver(m.from, text(copyFor("en").failed), !!opts.simulated).catch(() => {});
    });
}
