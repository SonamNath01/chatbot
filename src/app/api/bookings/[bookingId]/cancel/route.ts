import { z } from "zod";
import { canAccessBooking } from "@/lib/booking/access";
import { cancelBooking } from "@/lib/booking/refunds";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ token: z.string().optional(), confirm: z.literal(true), reason: z.string().max(200).default("Customer request") });

export const POST = route(async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/cancel">) => {
  await rateLimit("cancel", 5, 60);
  const { bookingId } = await ctx.params;
  const body = await parseJson(req, Body);
  const { allowed } = await canAccessBooking(bookingId, body.token);
  if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  return ok(await cancelBooking({ bookingId, initiatedBy: "customer", reason: body.reason }));
});
