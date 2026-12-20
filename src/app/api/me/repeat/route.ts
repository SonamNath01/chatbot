import { z } from "zod";
import { repeatHold } from "@/lib/account/bookings";
import { requirePhone } from "@/lib/account/session";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ showId: z.uuid(), count: z.number().int().min(1).max(10).optional() });

/** "Same seats as last time" (or the best seats for saved preferences), held for this browser. */
export const POST = route(async (req: Request) => {
  const phone = await requirePhone();
  const sessionId = await getSessionId();
  await rateLimit("me-repeat", 20, 600, sessionId);
  const { showId, count } = await parseJson(req, Body);
  return ok(await repeatHold(phone, showId, sessionId, count));
});
