import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ChatStreamEvent, Language } from "@/lib/types";
import { botMessages } from "@/messages/bot";
import { detectLanguage } from "./language";
import type { BotContext, PageContext } from "./types";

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
}

export async function* runTurn(input: TurnInput): AsyncGenerator<ChatStreamEvent> {
  const externalId = input.waPhone?.replace(/\D/g, "") || null;
  const sessionId = input.sessionId ?? (externalId ? `wa:${externalId}` : null);
  let conv = input.conversationId
    ? await db.query.conversations.findFirst({
        where: and(
          eq(schema.conversations.id, input.conversationId),
          eq(schema.conversations.channel, input.channel),
        ),
      })
    : externalId
      ? await db.query.conversations.findFirst({
          where: and(
            eq(schema.conversations.channel, "whatsapp"),
            eq(schema.conversations.externalId, externalId),
          ),
        })
      : undefined;
  if (conv && input.channel === "web" && conv.sessionId !== sessionId) conv = undefined;
  const language = input.message
    ? detectLanguage(input.message, input.language).language
    : (input.language ?? "en");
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
  yield { type: "meta", conversationId: conv.id, language, status: conv.status };
  const text = botMessages(language).greeting;
  yield { type: "token", text };
  const [m] = await db
    .insert(schema.messages)
    .values({ conversationId: conv.id, role: "assistant", content: text, language })
    .returning();
  yield { type: "done", messageId: m.id, language, fallback: true };
}
