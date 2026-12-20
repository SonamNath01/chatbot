import { z } from "zod";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";
import { createPoll } from "../friends";

const Body = z.object({ showIds: z.array(z.string().uuid()).min(2).max(3) });

/** Starts a watch-party poll of 2–3 shows to share with friends. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("chat-poll", 10, 3600, sessionId);
  await rateLimit("chat-poll-ip", 30, 3600);
  const b = await parseJson(req, Body);
  return ok({ id: await createPoll(sessionId, b.showIds) }, { status: 201 });
});
