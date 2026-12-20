import "server-only";
import { and, asc, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { maskPII } from "@/lib/ai/pii";
import { fromIST, addDaysKey } from "@/lib/time";

const PAGE = 40;

export interface ConversationQuery {
  q?: string;
  channel?: "web" | "whatsapp";
  language?: string;
  status?: string;
  from?: string;
  to?: string;
  handedOff?: boolean;
  page?: number;
}

const esc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Initial plus dots: "Priya Shah" → "P••••". */
export const maskName = (n: string | null | undefined) => (n ? `${n.trim()[0] ?? ""}••••` : null);

/** Matches count only where the text still matches once masked, so search can't probe hidden details. */
export async function searchConversations(f: ConversationQuery) {
  const where: SQL[] = [];
  if (f.channel) where.push(eq(schema.conversations.channel, f.channel));
  if (f.language) where.push(sql`${schema.conversations.language}::text = ${f.language}`);
  if (f.status) where.push(sql`${schema.conversations.status}::text = ${f.status}`);
  if (f.from) where.push(gte(schema.conversations.createdAt, fromIST(f.from)));
  if (f.to) where.push(lt(schema.conversations.createdAt, fromIST(addDaysKey(f.to, 1))));
  if (f.handedOff)
    where.push(sql`exists (select 1 from handoffs h where h.conversation_id = conversations.id)`);
  const q = f.q?.trim();
  if (q)
    where.push(
      sql`exists (select 1 from messages m where m.conversation_id = conversations.id and m.role in ('user', 'assistant', 'staff') and m.content ilike ${`%${esc(q)}%`})`,
    );
  const page = Math.max(0, f.page ?? 0);
  const rows = await db
    .select({
      id: schema.conversations.id,
      channel: schema.conversations.channel,
      language: schema.conversations.language,
      status: schema.conversations.status,
      createdAt: schema.conversations.createdAt,
      lastMessageAt: schema.conversations.lastMessageAt,
      tokens: schema.conversations.tokensUsed,
      messages: sql<number>`(select count(*)::int from messages m where m.conversation_id = conversations.id and m.role <> 'tool')`,
      first: sql<
        string | null
      >`(select m.content from messages m where m.conversation_id = conversations.id and m.role = 'user' order by m.created_at limit 1)`,
      hit: q
        ? sql<
            string | null
          >`(select m.content from messages m where m.conversation_id = conversations.id and m.role in ('user', 'assistant', 'staff') and m.content ilike ${`%${esc(q)}%`} order by m.created_at limit 1)`
        : sql<null>`null`,
      handedOff: sql<boolean>`exists (select 1 from handoffs h where h.conversation_id = conversations.id)`,
      booked: sql<boolean>`exists (select 1 from bookings b where b.conversation_id = conversations.id and b.status in ('paid', 'checked_in', 'cancelled', 'refunded'))`,
    })
    .from(schema.conversations)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(schema.conversations.createdAt))
    .limit(PAGE + 1)
    .offset(page * PAGE);
  return {
    page,
    more: rows.length > PAGE,
    rows: rows.slice(0, PAGE).flatMap((r) => {
      const pii = maskPII();
      const hit = r.hit ? pii.mask(r.hit) : null;
      if (q && !hit?.toLowerCase().includes(q.toLowerCase())) return [];
      return {
        ...r,
        createdAt: r.createdAt.toISOString(),
        lastMessageAt: r.lastMessageAt?.toISOString() ?? null,
        first: r.first ? pii.mask(r.first).slice(0, 160) : null,
        hit: hit ? snippet(hit, q!) : null,
      };
    }),
  };
}

/** A window of text around the first match, so long messages still show why they matched. */
export function snippet(text: string, q: string, radius = 60) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text.slice(0, radius * 2);
  const start = Math.max(0, i - radius);
  return `${start ? "…" : ""}${text.slice(start, i + q.length + radius)}${i + q.length + radius < text.length ? "…" : ""}`;
}

/** Every message, tool call and hand-off in order, with personal details masked. */
export async function getReplay(id: string) {
  const conv = await db.query.conversations.findFirst({ where: eq(schema.conversations.id, id) });
  if (!conv) return null;
  const [messages, handoffs, bookings] = await Promise.all([
    db
      .select({ m: schema.messages, staffName: schema.staff.displayName })
      .from(schema.messages)
      .leftJoin(schema.staff, eq(schema.staff.userId, schema.messages.staffId))
      .where(eq(schema.messages.conversationId, id))
      .orderBy(asc(schema.messages.createdAt)),
    db.select().from(schema.handoffs).where(eq(schema.handoffs.conversationId, id)),
    db
      .select({
        code: schema.bookings.code,
        status: schema.bookings.status,
        totalPaise: schema.bookings.totalPaise,
      })
      .from(schema.bookings)
      .where(eq(schema.bookings.conversationId, id)),
  ]);
  const pii = maskPII();
  return {
    conversation: {
      id: conv.id,
      channel: conv.channel,
      language: conv.language,
      status: conv.status,
      tokens: conv.tokensUsed,
      usedVoice: conv.usedVoice,
      createdAt: conv.createdAt.toISOString(),
      summary: conv.summary ? pii.mask(conv.summary) : null,
    },
    handoffs: handoffs.map((h) => ({
      trigger: h.trigger,
      reason: pii.mask(h.reason),
      status: h.status,
      requestedAt: h.requestedAt.toISOString(),
      acceptedAt: h.acceptedAt?.toISOString() ?? null,
    })),
    bookings,
    steps: messages.map(({ m, staffName }) => ({
      id: m.id,
      role: m.role,
      content: pii.mask(m.content),
      cards: (m.cards as { kind?: string }[]).map((c) => c?.kind ?? "card"),
      tools: m.toolCalls.map((t) => ({
        name: t.name,
        args: pii.maskDeep(t.args),
        ok: t.ok,
        ms: t.ms,
        error: t.error,
        result: t.result === undefined ? undefined : pii.maskDeep(t.result),
      })),
      intent: m.intent,
      failed: m.failed,
      tokens: m.tokens,
      viaVoice: m.viaVoice,
      staffName,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export type Replay = NonNullable<Awaited<ReturnType<typeof getReplay>>>;
