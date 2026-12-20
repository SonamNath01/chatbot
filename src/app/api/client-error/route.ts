import { z } from "zod";
import { getSessionId, logError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ message: z.string().min(1).max(500), path: z.string().max(300) });

/** Browser errors into error_log, capped per session and site-wide so a loop can't flood it. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("client-error", 10, 3600, sessionId);
  await rateLimit("client-error-all", 300, 3600, "all");
  const b = await parseJson(req, Body);
  await logError("client", b.message, b.path.split("?")[0]);
  return ok({ ok: true });
});
