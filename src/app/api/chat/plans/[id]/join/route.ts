import { z } from "zod";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";
import { getPlan, joinPlan } from "../../../friends";

const Body = z.object({ name: z.string().trim().min(1).max(40) });

/** A friend says they're in. */
export const POST = route(async (req: Request, ctx: RouteContext<"/api/chat/plans/[id]/join">) => {
  const { id } = await ctx.params;
  const sessionId = await getSessionId();
  await rateLimit("chat-join", 10, 600, sessionId);
  await rateLimit("chat-join-ip", 30, 600);
  const b = await parseJson(req, Body);
  await joinPlan(id, sessionId, b.name);
  return ok(await getPlan(id, sessionId));
});
