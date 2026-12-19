import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requestHandoff } from "@/lib/bot/handoff";
import { parsePhone } from "@/lib/bot/parse";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";
import type { ChatCard } from "@/lib/types";
import { ownConversation } from "../auth";

const Body = z.object({
  reason: z.string().trim().max(200).optional(),
  callbackPhone: z.string().trim().max(20).optional(),
});

/** The customer asks for a person. Out of hours it records a callback instead. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/chat/[conversationId]/handoff">) => {
    const { conversationId } = await ctx.params;
    const { conv, sessionId } = await ownConversation(conversationId);
    await rateLimit("chat-handoff", 6, 600, sessionId);
    const b = await parseJson(req, Body);
    const callbackPhone = b.callbackPhone ? parsePhone(b.callbackPhone) : null;
    if (b.callbackPhone && !callbackPhone)
      throw new HttpError(422, "INVALID_PHONE", "That doesn't look like a 10-digit mobile number.");
    const r = await requestHandoff(conv.id, {
      reason: b.reason || "Customer asked for a person",
      trigger: "user_request",
      callbackPhone,
    });
    const cards: ChatCard[] =
      r.status === "waiting"
        ? [{ kind: "handoff", status: "waiting" }]
        : r.status === "callback"
          ? [{ kind: "handoff", status: "callback" }]
          : [];
    if (r.status !== "already") {
      await db
        .insert(schema.messages)
        .values({
          conversationId: conv.id,
          role: "assistant",
          content: r.message,
          cards,
          language: conv.language,
          intent: "handoff",
        });
      if (r.status === "waiting")
        await db
          .update(schema.conversations)
          .set({ context: { ...conv.context, handoffPending: true } })
          .where(eq(schema.conversations.id, conv.id));
    }
    return ok({ status: r.status, message: r.message });
  },
);
