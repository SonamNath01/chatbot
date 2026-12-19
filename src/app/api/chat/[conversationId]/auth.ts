import "server-only";
import { findConversation } from "@/lib/bot/engine";
import { getSessionId, HttpError } from "@/lib/http";

/** The conversation, only if it belongs to this browser session. Anything else is a 404. */
export async function ownConversation(conversationId: string) {
  const sessionId = await getSessionId();
  const conv = await findConversation("web", { conversationId, sessionId });
  if (!conv) throw new HttpError(404, "NOT_FOUND", "Conversation not found.");
  return { conv, sessionId };
}
