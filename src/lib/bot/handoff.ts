import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { publish } from "@/lib/realtime/bus";
import { getBotSettings } from "@/lib/settings";
import type { StaffContext } from "@/lib/staff";
import { fmtIST } from "@/lib/time";
import type { Language } from "@/lib/types";
import { botMessages } from "@/messages/bot";
import { fmt } from "@/lib/i18n";
import { HttpError } from "@/lib/http";
import { CONVERSATION, HANDOFF, move } from "@/lib/states";

export type HandoffTrigger =
  "user_request" | "unsure" | "payment_failed" | "refund_dispute" | "staff" | "other";

export interface HandoffRequestResult {
  status: "waiting" | "callback" | "needs_phone" | "already" | "disabled";
  handoffId?: string;
  message: string;
}

/** Hook used to deliver staff/system messages to WhatsApp users. Registered by the WhatsApp adapter. */
type OutboundHook = (conversationId: string, text: string) => Promise<void>;
const g = globalThis as unknown as { __ivlHandoffOutbound?: OutboundHook };
export const setHandoffOutbound = (fn: OutboundHook) => {
  g.__ivlHandoffOutbound = fn;
};

async function deliver(conv: { id: string; channel: string }, text: string) {
  if (conv.channel !== "whatsapp") return;
  if (!g.__ivlHandoffOutbound) await import("@/lib/whatsapp/outbound");
  await g.__ivlHandoffOutbound?.(conv.id, text).catch(() => {});
}

export async function isWithinWorkingHours(now = new Date()) {
  const s = await getBotSettings();
  const day = Number(fmtIST(now, "i")) % 7;
  if (!s.workingHours.days.includes(day)) return { open: false, hours: s.workingHours };
  const hm = fmtIST(now, "HH:mm");
  const open =
    s.workingHours.open <= s.workingHours.close
      ? hm >= s.workingHours.open && hm < s.workingHours.close
      : hm >= s.workingHours.open || hm < s.workingHours.close;
  return { open, hours: s.workingHours };
}

async function getConv(conversationId: string) {
  const c = await db.query.conversations.findFirst({
    where: eq(schema.conversations.id, conversationId),
  });
  if (!c) throw new Error("Conversation not found");
  return c;
}

async function systemMessage(conversationId: string, content: string, staffName?: string) {
  const [m] = await db
    .insert(schema.messages)
    .values({ conversationId, role: "system", content })
    .returning();
  await publish(`conv:${conversationId}`, {
    type: "message",
    conversationId,
    message: { id: m.id, role: "system", content, staffName, createdAt: m.createdAt.toISOString() },
  }).catch(() => {});
  return m;
}

/**
 * Puts a conversation in the staff queue. Out of hours, it records a callback request instead
 * (needs a phone number: the WhatsApp sender, a known contact, or `callbackPhone`).
 */
export async function requestHandoff(
  conversationId: string,
  opts: { reason: string; trigger: HandoffTrigger; callbackPhone?: string | null },
): Promise<HandoffRequestResult> {
  const conv = await getConv(conversationId);
  const t = botMessages(conv.language);
  const settings = await getBotSettings();
  if (!settings.handoffEnabled) return { status: "disabled", message: t.unsureOffer };
  if (conv.status === "waiting_human" || conv.status === "human")
    return { status: "already", message: t.handoffWaiting };

  const { open, hours } = await isWithinWorkingHours();
  if (!open) {
    const ctxPhone = (conv.context as { contact?: { phone?: string } }).contact?.phone;
    const phone =
      opts.callbackPhone ??
      (conv.channel === "whatsapp" && conv.externalId
        ? `+${conv.externalId.replace(/^\+/, "")}`
        : ctxPhone);
    if (!phone)
      return {
        status: "needs_phone",
        message: fmt(t.outOfHours, { open: hours.open, close: hours.close }),
      };
    const [h] = await db
      .insert(schema.handoffs)
      .values({
        conversationId,
        reason: opts.reason,
        trigger: opts.trigger,
        status: "callback",
        callbackPhone: phone,
      })
      .returning();
    await publish("inbox", { type: "inbox", conversationId, action: "new" }).catch(() => {});
    return { status: "callback", handoffId: h.id, message: fmt(t.callbackTaken, { phone }) };
  }

  const [h] = await db
    .insert(schema.handoffs)
    .values({ conversationId, reason: opts.reason, trigger: opts.trigger, status: "waiting" })
    .returning();
  await db
    .update(schema.conversations)
    .set({ status: "waiting_human" })
    .where(eq(schema.conversations.id, conversationId));
  await publish(`conv:${conversationId}`, {
    type: "conversation",
    conversationId,
    status: "waiting_human",
  }).catch(() => {});
  await publish("inbox", { type: "inbox", conversationId, action: "new" }).catch(() => {});
  return { status: "waiting", handoffId: h.id, message: t.handoffWaiting };
}

export interface InboxItem {
  conversationId: string;
  channel: "web" | "whatsapp" | "box_office" | "admin";
  status: "bot" | "waiting_human" | "human" | "closed";
  language: Language;
  customer: string;
  reason: string;
  trigger: string;
  handoffStatus: string;
  requestedAt: string;
  acceptedAt: string | null;
  waitingSeconds: number;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  callbackPhone: string | null;
  lastMessage: { role: string; content: string; at: string } | null;
}

/**
 * The staff queue. `status`: "open" (waiting + active + callbacks, default), "waiting", "active", "callback", "closed", "all".
 */
export async function listInbox(
  filter: {
    status?: "open" | "waiting" | "active" | "callback" | "closed" | "all";
    staffId?: string;
    limit?: number;
  } = {},
): Promise<InboxItem[]> {
  const st = filter.status ?? "open";
  const statuses: ("waiting" | "active" | "returned" | "callback" | "closed")[] =
    st === "open"
      ? ["waiting", "active", "callback"]
      : st === "all"
        ? ["waiting", "active", "callback", "returned", "closed"]
        : st === "closed"
          ? ["closed", "returned"]
          : [st];
  const rows = await db
    .select({ h: schema.handoffs, c: schema.conversations, staffName: schema.staff.displayName })
    .from(schema.handoffs)
    .innerJoin(schema.conversations, eq(schema.conversations.id, schema.handoffs.conversationId))
    .leftJoin(schema.staff, eq(schema.staff.userId, schema.conversations.assignedStaffId))
    .where(
      and(
        inArray(schema.handoffs.status, statuses),
        filter.staffId ? eq(schema.handoffs.staffId, filter.staffId) : undefined,
      ),
    )
    .orderBy(desc(schema.handoffs.requestedAt))
    .limit(filter.limit ?? 100);
  const latestPerConv = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latestPerConv.has(r.c.id)) latestPerConv.set(r.c.id, r);
  const ids = [...latestPerConv.keys()];
  const last = ids.length
    ? await db.execute<{
        conversation_id: string;
        role: string;
        content: string;
        created_at: string;
      }>(sql`
        select distinct on (conversation_id) conversation_id, role, content, created_at
        from messages where conversation_id in (${sql.join(
          ids.map((i) => sql`${i}`),
          sql`, `,
        )})
        order by conversation_id, created_at desc`)
    : [];
  const lastBy = new Map(
    (
      last as unknown as {
        conversation_id: string;
        role: string;
        content: string;
        created_at: string;
      }[]
    ).map((m) => [m.conversation_id, m]),
  );
  const now = Date.now();
  return [...latestPerConv.values()].map(({ h, c, staffName }) => {
    const ctx = c.context as { contact?: { name?: string; phone?: string } };
    const lm = lastBy.get(c.id);
    return {
      conversationId: c.id,
      channel: c.channel,
      status: c.status,
      language: c.language,
      customer:
        ctx.contact?.name ||
        (c.channel === "whatsapp" && c.externalId
          ? `+${c.externalId.replace(/^\+/, "")}`
          : ctx.contact?.phone || "Web visitor"),
      reason: h.reason,
      trigger: h.trigger,
      handoffStatus: h.status,
      requestedAt: h.requestedAt.toISOString(),
      acceptedAt: h.acceptedAt?.toISOString() ?? null,
      waitingSeconds: Math.round(
        ((h.acceptedAt?.getTime() ?? now) - h.requestedAt.getTime()) / 1000,
      ),
      assignedStaffId: c.assignedStaffId,
      assignedStaffName: staffName ?? null,
      callbackPhone: h.callbackPhone,
      lastMessage: lm
        ? {
            role: lm.role,
            content: lm.content.slice(0, 200),
            at: new Date(lm.created_at).toISOString(),
          }
        : null,
    };
  });
}

export interface TranscriptMessage {
  id: string;
  role: "user" | "assistant" | "staff" | "system" | "tool";
  content: string;
  cards: unknown[];
  staffName: string | null;
  language: string | null;
  viaVoice: boolean;
  createdAt: string;
}

export async function getTranscript(conversationId: string) {
  const conv = await getConv(conversationId);
  const rows = await db
    .select({ m: schema.messages, staffName: schema.staff.displayName })
    .from(schema.messages)
    .leftJoin(schema.staff, eq(schema.staff.userId, schema.messages.staffId))
    .where(
      and(
        eq(schema.messages.conversationId, conversationId),
        sql`${schema.messages.role} <> 'tool'`,
      ),
    )
    .orderBy(asc(schema.messages.createdAt));
  const handoffs = await db
    .select()
    .from(schema.handoffs)
    .where(eq(schema.handoffs.conversationId, conversationId))
    .orderBy(desc(schema.handoffs.requestedAt));
  const ctx = conv.context as {
    contact?: { name?: string; phone?: string; email?: string };
    lastBookingId?: string;
    showId?: string;
  };
  return {
    conversation: {
      id: conv.id,
      channel: conv.channel,
      status: conv.status,
      language: conv.language,
      externalId: conv.externalId,
      usedVoice: conv.usedVoice,
      assignedStaffId: conv.assignedStaffId,
      contact: ctx.contact ?? null,
      lastBookingId: ctx.lastBookingId ?? null,
      showId: ctx.showId ?? null,
      createdAt: conv.createdAt.toISOString(),
    },
    handoffs: handoffs.map((h) => ({
      id: h.id,
      status: h.status,
      reason: h.reason,
      trigger: h.trigger,
      requestedAt: h.requestedAt.toISOString(),
      acceptedAt: h.acceptedAt?.toISOString() ?? null,
      closedAt: h.closedAt?.toISOString() ?? null,
      callbackPhone: h.callbackPhone,
    })),
    messages: rows.map(({ m, staffName }): TranscriptMessage => ({
      id: m.id,
      role: m.role,
      content: m.content,
      cards: m.cards,
      staffName: staffName ?? null,
      language: m.language,
      viaVoice: m.viaVoice,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

async function openHandoff(conversationId: string) {
  const [h] = await db
    .select()
    .from(schema.handoffs)
    .where(
      and(
        eq(schema.handoffs.conversationId, conversationId),
        inArray(schema.handoffs.status, ["waiting", "active", "callback"]),
      ),
    )
    .orderBy(desc(schema.handoffs.requestedAt))
    .limit(1);
  return h ?? null;
}

/** Staff takes over. The customer sees "<name> from Box Office joined". */
export async function acceptHandoff(conversationId: string, staff: StaffContext) {
  const conv = await getConv(conversationId);
  const existing = await openHandoff(conversationId);
  if (existing) {
    const [taken] = await move(
      db,
      schema.handoffs,
      HANDOFF,
      eq(schema.handoffs.id, existing.id),
      "active",
      {
        staffId: staff.userId,
        acceptedAt: existing.acceptedAt ?? new Date(),
      },
    );
    if (!taken && existing.staffId && existing.staffId !== staff.userId)
      throw new HttpError(409, "TAKEN", "Someone else is already helping this customer.");
  } else
    await db.insert(schema.handoffs).values({
      conversationId,
      reason: "Staff joined",
      trigger: "staff",
      status: "active",
      staffId: staff.userId,
      acceptedAt: new Date(),
    });
  await db
    .update(schema.conversations)
    .set({ status: "human", assignedStaffId: staff.userId })
    .where(eq(schema.conversations.id, conversationId));
  const text = fmt(botMessages(conv.language).handoffJoined, { name: staff.name });
  await systemMessage(conversationId, text, staff.name);
  await publish(`conv:${conversationId}`, {
    type: "conversation",
    conversationId,
    status: "human",
    staffName: staff.name,
  }).catch(() => {});
  await publish("inbox", { type: "inbox", conversationId, action: "updated" }).catch(() => {});
  await deliver(conv, text);
  return { ok: true as const, message: text };
}

export async function sendStaffMessage(conversationId: string, staff: StaffContext, text: string) {
  const body = text.trim().slice(0, 2000);
  if (!body) throw new Error("Empty message");
  const conv = await getConv(conversationId);
  if (conv.status !== "human") await acceptHandoff(conversationId, staff);
  const [m] = await db
    .insert(schema.messages)
    .values({ conversationId, role: "staff", content: body, staffId: staff.userId })
    .returning();
  await db
    .update(schema.conversations)
    .set({ lastMessageAt: new Date() })
    .where(eq(schema.conversations.id, conversationId));
  await publish(`conv:${conversationId}`, {
    type: "message",
    conversationId,
    message: {
      id: m.id,
      role: "staff",
      content: body,
      staffName: staff.name,
      createdAt: m.createdAt.toISOString(),
    },
  }).catch(() => {});
  await publish("inbox", { type: "inbox", conversationId, action: "updated" }).catch(() => {});
  await deliver(conv, `${staff.name}: ${body}`);
  return { id: m.id, createdAt: m.createdAt.toISOString() };
}

export async function returnToBot(conversationId: string, staff: StaffContext) {
  const conv = await getConv(conversationId);
  const h = await openHandoff(conversationId);
  if (h)
    await move(db, schema.handoffs, HANDOFF, eq(schema.handoffs.id, h.id), "returned", {
      closedAt: new Date(),
      staffId: h.staffId ?? staff.userId,
    });
  await move(
    db,
    schema.conversations,
    CONVERSATION,
    eq(schema.conversations.id, conversationId),
    "bot",
    {
      assignedStaffId: null,
      unsureCount: 0,
      paymentFailures: 0,
      context: sql`(${schema.conversations.context} - 'awaitingConfirm') - (case when ${schema.conversations.context}->>'flow' in ('cancel_confirm', 'confirm_pay') then 'flow' else '' end)`,
    },
  );
  const text = botMessages(conv.language).handoffReturned;
  await systemMessage(conversationId, text);
  await publish(`conv:${conversationId}`, {
    type: "conversation",
    conversationId,
    status: "bot",
  }).catch(() => {});
  await publish("inbox", { type: "inbox", conversationId, action: "closed" }).catch(() => {});
  await deliver(conv, text);
  return { ok: true as const };
}

export async function closeConversation(conversationId: string, staff: StaffContext) {
  const h = await openHandoff(conversationId);
  if (h)
    await move(db, schema.handoffs, HANDOFF, eq(schema.handoffs.id, h.id), "closed", {
      closedAt: new Date(),
      staffId: h.staffId ?? staff.userId,
    });
  await db
    .update(schema.conversations)
    .set({ status: "closed", assignedStaffId: null })
    .where(eq(schema.conversations.id, conversationId));
  await publish(`conv:${conversationId}`, {
    type: "conversation",
    conversationId,
    status: "closed",
  }).catch(() => {});
  await publish("inbox", { type: "inbox", conversationId, action: "closed" }).catch(() => {});
  return { ok: true as const };
}

export async function publishTyping(conversationId: string, who: "staff" | "user") {
  await publish(`conv:${conversationId}`, { type: "typing", conversationId, who }).catch(() => {});
}
