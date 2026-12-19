import { sseResponse } from "@/lib/realtime/bus";
import { fail } from "@/lib/http";
import { ownConversation } from "../auth";

export const maxDuration = 300;

/** Staff messages, typing and status changes for the owning session (Server-Sent Events). */
export async function GET(req: Request, ctx: RouteContext<"/api/chat/[conversationId]/live">) {
  const { conversationId } = await ctx.params;
  try {
    const { conv } = await ownConversation(conversationId);
    return sseResponse([`conv:${conv.id}`], req.signal, (send) =>
      send({ type: "hello", status: conv.status }),
    );
  } catch (e) {
    return fail(e);
  }
}
