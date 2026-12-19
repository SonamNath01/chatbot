import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { releaseSeats } from "@/lib/booking/holds";
import { ok, route } from "@/lib/http";
import { ownConversation } from "../auth";

/** "Start over": releases held seats and closes the conversation. The next message starts a fresh one. */
export const POST = route(
  async (_req: Request, ctx: RouteContext<"/api/chat/[conversationId]/reset">) => {
    const { conversationId } = await ctx.params;
    const { conv, sessionId } = await ownConversation(conversationId);
    const showId = (conv.context as { showId?: string }).showId;
    if (showId) await releaseSeats({ showId, sessionId });
    if (conv.status === "bot")
      await db
        .update(schema.conversations)
        .set({ status: "closed" })
        .where(eq(schema.conversations.id, conv.id));
    return ok({ ok: true });
  },
);
