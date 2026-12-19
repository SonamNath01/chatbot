import { z } from "zod";
import { checkoutUpgrades } from "@/lib/booking/upgrades";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ showId: z.uuid() });

export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("upgrades", 30, 60, sessionId);
  const { showId } = await parseJson(req, Body);
  return ok(await checkoutUpgrades(showId, sessionId));
});
