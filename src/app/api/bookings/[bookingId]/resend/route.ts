import { z } from "zod";
import { canAccessBooking } from "@/lib/booking/access";
import { resendTicket } from "@/lib/notify";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  token: z.string().optional(),
  via: z
    .array(z.enum(["email", "whatsapp"]))
    .min(1)
    .default(["email", "whatsapp"]),
});

export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/resend">) => {
    const { bookingId } = await ctx.params;
    const body = await parseJson(req, Body);
    const { allowed } = await canAccessBooking(bookingId, body.token);
    if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    await rateLimit("resend", 3, 300, bookingId);
    return ok(await resendTicket(bookingId, body.via));
  },
);
