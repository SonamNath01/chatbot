import { getTranscript } from "@/lib/bot/handoff";
import { planOf } from "@/lib/bot/plan";
import type { BotContext } from "@/lib/bot/types";
import { ok, rateLimit, route } from "@/lib/http";
import { ownConversation } from "./auth";

/** Transcript for the owning browser session. */
export const GET = route(async (_req: Request, ctx: RouteContext<"/api/chat/[conversationId]">) => {
  const { conversationId } = await ctx.params;
  const { conv, sessionId } = await ownConversation(conversationId);
  await rateLimit("chat-history", 60, 60, sessionId);
  const t = await getTranscript(conv.id);
  return ok(
    {
      conversation: { id: conv.id, status: conv.status, language: conv.language },
      plan: await planOf(conv.context as unknown as BotContext, sessionId, conv.language),
      messages: t.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        cards: m.cards,
        language: m.language,
        viaVoice: m.viaVoice,
        staffName: m.staffName,
        createdAt: m.createdAt,
      })),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
