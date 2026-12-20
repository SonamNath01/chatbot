import { z } from "zod";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";
import { createPlan } from "../friends";

const Body = z.object({
  showId: z.string().uuid(),
  host: z.string().trim().max(40).optional(),
});

/** Shares this browser's held seats for a show as a plan link friends can open and join. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("chat-plan", 10, 3600, sessionId);
  await rateLimit("chat-plan-ip", 30, 3600);
  const b = await parseJson(req, Body);
  return ok({ id: await createPlan(sessionId, b.showId, b.host) }, { status: 201 });
});
