import { adminRoute } from "@/lib/admin/guard";
import { routedTo } from "@/lib/admin/routing";
import { listInbox } from "@/lib/bot/handoff";
import { getAgentLanguages } from "@/lib/settings";

/** Waiting count for the badge, plus which waiting chats are routed to this agent by language. */
export const GET = adminRoute("inbox", async (staff) => {
  const [waiting, languages] = await Promise.all([
    listInbox({ status: "waiting" }),
    getAgentLanguages(),
  ]);
  return Response.json(
    {
      waiting: waiting.length,
      forYou: waiting
        .filter((w) => routedTo(w, staff.userId, languages))
        .map((w) => w.conversationId),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
