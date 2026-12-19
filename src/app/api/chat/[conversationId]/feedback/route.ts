import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";
import { ownConversation } from "../auth";

const Body = z.object({
  messageId: z.string().uuid(),
  rating: z.enum(["up", "down"]),
  reason: z.enum(["wrong", "unclear", "unhelpful", "other"]).optional(),
  note: z.string().trim().max(500).optional(),
});

/** Thumbs up or down on one answer. A thumbs down with a reason is a report staff see in admin. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/chat/[conversationId]/feedback">) => {
    const { conversationId } = await ctx.params;
    const { conv, sessionId } = await ownConversation(conversationId);
    await rateLimit("chat-feedback", 20, 600, sessionId);
    const b = await parseJson(req, Body);
    const [msg] = await db
      .select({ content: schema.messages.content })
      .from(schema.messages)
      .where(
        and(
          eq(schema.messages.id, b.messageId),
          eq(schema.messages.conversationId, conv.id),
          inArray(schema.messages.role, ["assistant", "staff"]),
        ),
      );
    if (!msg) throw new HttpError(404, "NOT_FOUND", "Message not found.");
    const row = {
      rating: b.rating,
      reason: b.rating === "down" ? (b.reason ?? null) : null,
      note: b.rating === "down" ? (b.note ?? null) : null,
      answer: msg.content.slice(0, 2000),
      status: "open" as const,
    };
    await db
      .insert(schema.chatFeedback)
      .values({ conversationId: conv.id, messageId: b.messageId, ...row })
      .onConflictDoUpdate({
        target: [schema.chatFeedback.conversationId, schema.chatFeedback.messageId],
        set: row,
      });
    return ok({ ok: true });
  },
);
