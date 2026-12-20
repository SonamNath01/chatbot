import { z } from "zod";
import { joinWaitlist, leaveWaitlist, seatShortcuts } from "@/lib/account/bookings";
import { currentPhone, requirePhone } from "@/lib/account/session";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ showId: z.uuid(), seats: z.number().int().min(1).max(10).default(2) });

/** `?showId=`: sign-in state, last seats on this screen, sold-out and waitlist status for the seat page. */
export const GET = route(async (req: Request) => {
  const showId = new URL(req.url).searchParams.get("showId");
  if (!z.uuid().safeParse(showId).success) throw new HttpError(404, "NOT_FOUND", "Not found");
  const sessionId = await getSessionId();
  await rateLimit("me-seat-shortcuts", 60, 60, sessionId);
  return ok(await seatShortcuts(await currentPhone(), showId!, sessionId));
});

export const POST = route(async (req: Request) => {
  const phone = await requirePhone();
  await rateLimit("me-waitlist", 20, 3600, phone);
  const { showId, seats } = await parseJson(req, Body);
  return ok(await joinWaitlist(phone, showId, seats));
});

export const DELETE = route(async (req: Request) => {
  const phone = await requirePhone();
  const { showId } = await parseJson(req, Body.pick({ showId: true }));
  await leaveWaitlist(phone, showId);
  return ok({ left: true });
});
