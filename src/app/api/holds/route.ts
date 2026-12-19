import { z } from "zod";
import { holdSeats, releaseSeats } from "@/lib/booking/holds";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

const Hold = z.object({ showId: z.uuid(), seatIds: z.array(z.uuid()).min(1).max(10) });
const Release = z.object({ showId: z.uuid(), seatIds: z.array(z.uuid()).max(10).optional() });

export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("holds", 60, 60, sessionId);
  await rateLimit("holds-ip", 120, 60);
  const body = await parseJson(req, Hold);
  const result = await holdSeats({ ...body, sessionId });
  return ok(result, { status: result.ok ? 200 : 409 });
});

export const DELETE = route(async (req: Request) => {
  const sessionId = await getSessionId();
  const body = await parseJson(req, Release);
  return ok({ released: await releaseSeats({ ...body, sessionId }) });
});
