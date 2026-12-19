import { z } from "zod";
import { joinWaitlist, leaveWaitlist } from "@/lib/account/bookings";
import { requirePhone } from "@/lib/account/session";
import { ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ showId: z.uuid(), seats: z.number().int().min(1).max(10).default(2) });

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
