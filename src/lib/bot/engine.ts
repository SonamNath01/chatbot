import "server-only";
import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getLLM, LLMUnavailableError, type LLMMessage } from "@/lib/ai/gemini";
import { publish } from "@/lib/realtime/bus";
import { errorMessage } from "@/lib/http";
import { getBotSettings } from "@/lib/settings";
import { fmtIST } from "@/lib/time";
import type { ChatCard, ChatStreamEvent, Language } from "@/lib/types";
import { botMessages } from "@/messages/bot";
import {
  action,
  card,
  careTurn,
  executeCancel,
  executePayment,
  exactFaq,
  guided,
  handoff,
  looksLikeInjection,
  contextReplies,
  menuReplies,
  pageGreeting,
  parseCommand,
  say,
  startOver,
  type TurnState,
} from "./flow";
import { requestHandoff } from "./handoff";
import { detectLanguage } from "./language";
import { llmTurn, summarise } from "./llm";
import {
  isAffirmative,
  isNegative,
  mentionsDispute,
  parseBookingCode,
  parseEmail,
  parsePhone,
  wantsHuman,
  wantsStartOver,
} from "./parse";
import type { BotContext, ConversationRow, PageContext, ToolContext } from "./types";

export interface TurnInput {
  channel: "web" | "whatsapp";
  conversationId?: string;
  sessionId?: string;
  waPhone?: string;
  message?: string;
  action?: { type: string; payload?: unknown };
  language?: Language;
  viaVoice?: boolean;
  page?: PageContext;
  /** Label to store for the user's turn when `message` is a button command. */
  display?: string;
}

const HISTORY = 12;
const SUMMARISE_AFTER = 24;

/** One conversational turn, shared by the web widget and WhatsApp. The first event is always `meta`. */
export async function* runTurn(input: TurnInput): AsyncGenerator<ChatStreamEvent> {
  const queue: ChatStreamEvent[] = [];
  let wake: (() => void) | null = null;
  let finished = false;
  const emit = (e: ChatStreamEvent) => {
    queue.push(e);
    wake?.();
  };
  const work = turn(input, emit)
    .catch((e) => {
      console.error("[bot] turn failed", errorMessage(e));
      emit({ type: "error", message: "" });
    })
    .finally(() => {
      finished = true;
      wake?.();
    });
  for (;;) {
    if (queue.length) {
      yield queue.shift()!;
      continue;
    }
    if (finished) break;
    await new Promise<void>((r) => (wake = r));
    wake = null;
  }
  await work;
}

/** Web conversations belong to one browser session; WhatsApp ones to the sender's number. */
export async function findConversation(
  channel: "web" | "whatsapp",
  ids: { conversationId?: string; sessionId?: string | null; externalId?: string | null },
) {
  if (ids.conversationId && /^[0-9a-f-]{36}$/i.test(ids.conversationId)) {
    const c = await db.query.conversations.findFirst({
      where: and(
        eq(schema.conversations.id, ids.conversationId),
        eq(schema.conversations.channel, channel),
      ),
    });
    if (c && (channel === "web" ? c.sessionId === ids.sessionId : c.externalId === ids.externalId))
      return c;
    return null;
  }
  if (channel === "whatsapp" && ids.externalId)
    return (
      (await db.query.conversations.findFirst({
        where: and(
          eq(schema.conversations.channel, "whatsapp"),
          eq(schema.conversations.externalId, ids.externalId),
        ),
      })) ?? null
    );
  return null;
}

function pickLanguage(text: string, previous: Language | null): Language {
  const g = detectLanguage(text, previous);
  if (!previous) return g.language;
  const short = text.trim().split(/\s+/).length <= 2;
  if ((g.script === "latin" || g.script === "none") && (short || g.confidence < 0.35))
    return previous;
  return g.language;
}

/** What a card showed, compact enough for the model's history (keeps ids so it can refer back). */
function cardDigest(c: ChatCard): string {
  switch (c.kind) {
    case "showtimes":
      return `showtimes ${c.groups
        .flatMap((g) =>
          g.shows.map(
            (x) =>
              `${(g.film ?? c.film)?.title ?? ""} ${g.cinema.name} ${fmtIST(x.startsAt, "EEE h:mm a")} show_id=${x.id}`,
          ),
        )
        .slice(0, 12)
        .join("; ")}`;
    case "films":
      return `films ${c.films.map((f) => f.title).join(", ")}`;
    case "seat_map":
      return `seat map show_id=${c.showId} suggested ${c.suggested.join(",")}`;
    case "booking":
    case "ticket":
      return `booking ${c.code} ${c.status}`;
    default:
      return c.kind;
  }
}

async function loadHistory(
  conv: ConversationRow,
  ctx: BotContext,
  excludeId: string,
): Promise<LLMMessage[]> {
  const rows = await db
    .select({
      id: schema.messages.id,
      role: schema.messages.role,
      content: schema.messages.content,
      cards: schema.messages.cards,
    })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.conversationId, conv.id),
        inArray(schema.messages.role, ["user", "assistant", "staff"]),
        ctx.summaryUpTo ? gt(schema.messages.createdAt, new Date(ctx.summaryUpTo)) : undefined,
      ),
    )
    .orderBy(desc(schema.messages.createdAt))
    .limit(HISTORY + 1);
  const out: LLMMessage[] = [];
  for (const m of rows.reverse()) {
    if (m.id === excludeId) continue;
    const digest = (m.cards as ChatCard[]).map(cardDigest).join(" ");
    const text =
      m.role === "staff"
        ? `[Box office staff] ${m.content}`
        : `${m.content}${digest ? ` [shown: ${digest}]` : ""}`;
    if (!text.trim()) continue;
    const role = m.role === "user" ? "user" : "model";
    const last = out[out.length - 1];
    if (last?.role === role) last.parts.push({ text });
    else out.push({ role, parts: [{ text }] });
  }
  while (out[0]?.role === "model") out.shift();
  return out;
}

async function maybeSummarise(conv: ConversationRow, ctx: BotContext) {
  const llm = getLLM();
  if (!llm) return 0;
  const rows = await db
    .select({
      role: schema.messages.role,
      content: schema.messages.content,
      createdAt: schema.messages.createdAt,
    })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.conversationId, conv.id),
        inArray(schema.messages.role, ["user", "assistant", "staff"]),
        ctx.summaryUpTo ? gt(schema.messages.createdAt, new Date(ctx.summaryUpTo)) : undefined,
      ),
    )
    .orderBy(asc(schema.messages.createdAt));
  if (rows.length < SUMMARISE_AFTER) return 0;
  const old = rows.slice(0, rows.length - HISTORY);
  const r = await summarise(
    llm,
    conv.summary,
    old.map((m) => `${m.role}: ${m.content.slice(0, 300)}`),
  ).catch(() => null);
  if (!r?.summary) return 0;
  ctx.summaryUpTo = old[old.length - 1].createdAt.toISOString();
  conv.summary = r.summary;
  return r.tokens;
}

async function turn(input: TurnInput, emit: (e: ChatStreamEvent) => void) {
  const externalId = input.waPhone?.replace(/\D/g, "") || null;
  const sessionId = input.sessionId ?? (externalId ? `wa:${externalId}` : null);
  if (!sessionId) throw new Error("A session or WhatsApp number is required");
  let conv = await findConversation(input.channel, {
    conversationId: input.conversationId,
    sessionId,
    externalId,
  });
  const text = (input.message ?? "").trim().slice(0, 1000);
  const cmd = input.action
    ? { type: input.action.type, payload: (input.action.payload ?? {}) as Record<string, unknown> }
    : text
      ? parseCommand(text)
      : null;
  const freeText = cmd ? "" : text;
  const isNew = !conv;
  const previous = isNew ? null : conv!.language;
  const language: Language = freeText
    ? pickLanguage(freeText, previous ?? input.language ?? null)
    : (previous ?? input.language ?? "en");

  if (!conv) {
    [conv] = await db
      .insert(schema.conversations)
      .values({
        channel: input.channel,
        externalId,
        sessionId,
        language,
        context: { turn: 0 } satisfies BotContext,
      })
      .returning();
  }
  const ctx: BotContext = { ...(conv.context as unknown as BotContext) };
  ctx.turn = (ctx.turn ?? 0) + 1;
  if (input.page) ctx.page = input.page;
  if (conv.status === "closed") conv.status = "bot";
  const wasBot = conv.status === "bot";
  const t = botMessages(language);
  const tc: ToolContext = {
    conv,
    ctx,
    sessionId,
    channel: input.channel,
    language,
    userText: freeText,
    baseUrl: (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  };
  const s: TurnState = {
    tc,
    t,
    emit,
    text: [],
    cards: [],
    replies: null,
    failed: false,
    intent: null,
    toolCalls: [],
    page: ctx.page,
  };
  emit({ type: "meta", conversationId: conv.id, language, status: conv.status });

  const display = (cmd && input.display ? input.display : text).slice(0, 2000);
  const now = new Date();
  const [userMsg] = display
    ? await db
        .insert(schema.messages)
        .values({
          conversationId: conv.id,
          role: "user",
          content: display,
          language,
          viaVoice: !!input.viaVoice,
        })
        .returning({ id: schema.messages.id })
    : [null];
  if (input.viaVoice) conv.usedVoice = true;

  let fallback = false;
  let tokens = 0;

  if (conv.status === "waiting_human" || conv.status === "human") {
    if (userMsg) {
      await publish(`conv:${conv.id}`, {
        type: "message",
        conversationId: conv.id,
        message: { id: userMsg.id, role: "user", content: display, createdAt: now.toISOString() },
      }).catch(() => {});
      await publish("inbox", { type: "inbox", conversationId: conv.id, action: "updated" }).catch(
        () => {},
      );
    }
    if (conv.status === "waiting_human" && ctx.handoffPending) {
      say(s, t.waitingForStaff);
      ctx.handoffPending = false;
    }
    s.replies = [];
    s.intent = "handoff";
  } else {
    emit({ type: "thinking" });
    if (cmd) {
      if (!(await action(s, cmd.type, cmd.payload))) {
        s.failed = true;
        say(s, t.didntGet);
        s.replies = menuReplies(t);
      }
    } else if (!freeText) {
      const page = isNew ? await pageGreeting(s) : null;
      say(s, page?.text ?? t.menuPrompt);
      s.replies = page ? [page.reply, ...menuReplies(t)] : menuReplies(t);
    } else if (wantsStartOver(freeText)) await startOver(s);
    else if (looksLikeInjection(freeText)) {
      s.intent = "injection";
      say(s, t.injection);
      s.replies = menuReplies(t);
    } else if (ctx.flow === "callback_phone" && parsePhone(freeText)) {
      s.intent = "handoff";
      const r = await requestHandoff(conv.id, {
        reason: "Callback requested",
        trigger: "user_request",
        callbackPhone: parsePhone(freeText),
      });
      delete ctx.flow;
      say(s, r.message);
      if (r.status === "callback") card(s, { kind: "handoff", status: "callback" });
      s.replies = [];
    } else if (await careTurn(s, freeText)) {
      delete ctx.awaitingConfirm;
    } else if (mentionsDispute(freeText))
      await handoff(s, "refund_dispute", `Refund dispute: ${freeText.slice(0, 140)}`);
    else if (wantsHuman(freeText)) await handoff(s, "user_request", "Customer asked for a person");
    else if (ctx.awaitingConfirm && isAffirmative(freeText)) {
      if (ctx.awaitingConfirm.action === "pay") await executePayment(s);
      else await executeCancel(s, ctx.awaitingConfirm.bookingId);
    } else if (ctx.awaitingConfirm && isNegative(freeText)) await action(s, "decline", {});
    else if (await exactFaq(s, freeText)) delete ctx.awaitingConfirm;
    else {
      delete ctx.awaitingConfirm;
      const slotAnswer =
        (ctx.flow === "contact" && (parsePhone(freeText) || parseEmail(freeText))) ||
        ((ctx.flow === "lookup_code" || ctx.flow === "lookup_phone") &&
          (parseBookingCode(freeText) || parsePhone(freeText)));
      const llm = slotAnswer ? null : getLLM();
      const settings = await getBotSettings();
      if (llm && conv.tokensUsed < settings.tokenBudget) {
        try {
          const history = await loadHistory(conv, ctx, userMsg?.id ?? "");
          tokens += await llmTurn(llm, s, freeText, history, conv.summary);
          if (s.tc.ctx.awaitingConfirm?.action === "pay") s.tc.ctx.flow = "confirm_pay";
        } catch (e) {
          if (!(e instanceof LLMUnavailableError)) throw e;
          console.warn("[bot] model unavailable, guided fallback:", e.reason);
          fallback = true;
          if (!s.text.length && !s.cards.length) {
            if (!ctx.aiDownNoticed) say(s, t.aiDown);
            ctx.aiDownNoticed = true;
            await guided(s, freeText);
          }
        }
      } else {
        fallback = true;
        await guided(s, freeText);
      }
    }

    if (s.failed) {
      conv.unsureCount += 1;
      if (conv.unsureCount >= 2 && tc.conv.status === "bot") {
        conv.unsureCount = 0;
        s.text.length = 0;
        say(s, t.unsure);
        await handoff(s, "unsure", "Assistant was unsure twice");
      }
    } else conv.unsureCount = 0;
  }

  if (wasBot && tc.conv.status === "waiting_human" && s.text.length) ctx.handoffPending = true;
  const replies = s.replies ?? (await contextReplies(s));
  const content = s.text.join(" ").trim();
  const [botMsg] =
    content || s.cards.length
      ? await db
          .insert(schema.messages)
          .values({
            conversationId: conv.id,
            role: "assistant",
            content,
            cards: s.cards,
            toolCalls: s.toolCalls,
            language,
            failed: s.failed,
            tokens,
            intent: s.intent,
          })
          .returning({ id: schema.messages.id })
      : [null];
  if (userMsg)
    await db
      .update(schema.messages)
      .set({ intent: s.failed ? "unknown" : (s.intent ?? "chat") })
      .where(eq(schema.messages.id, userMsg.id));

  if (replies.length) emit({ type: "quick_replies", replies });
  emit({ type: "done", messageId: botMsg?.id ?? "", language, fallback });

  if (!fallback && tokens) tokens += await maybeSummarise(conv, ctx);
  await db
    .update(schema.conversations)
    .set({
      language,
      context: ctx as unknown as Record<string, unknown>,
      summary: conv.summary,
      unsureCount: conv.unsureCount,
      paymentFailures: conv.paymentFailures,
      tokensUsed: conv.tokensUsed + tokens,
      usedVoice: conv.usedVoice,
      lastMessageAt: new Date(),
      ...(userMsg ? { lastUserMessageAt: now } : {}),
      ...(conv.status === "bot" ? { status: "bot" as const } : {}),
    })
    .where(eq(schema.conversations.id, conv.id));
}
