import { z } from "zod";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";
import { getPoll, vote } from "../../../friends";

const Body = z.object({
  showId: z.string().uuid(),
  name: z.string().trim().max(40).optional(),
});

/** One vote per browser; voting again changes it. */
export const POST = route(async (req: Request, ctx: RouteContext<"/api/chat/polls/[id]/vote">) => {
  const { id } = await ctx.params;
  const sessionId = await getSessionId();
  await rateLimit("chat-vote", 30, 600, sessionId);
  await rateLimit("chat-vote-ip", 40, 600);
  const b = await parseJson(req, Body);
  await vote(id, sessionId, b.showId, b.name);
  return ok(await getPoll(id, sessionId));
});
