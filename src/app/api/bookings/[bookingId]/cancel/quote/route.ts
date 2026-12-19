import { z } from "zod";
import { canAccessBooking } from "@/lib/booking/access";
import { quoteBookingCancellation } from "@/lib/booking/refunds";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  token: z.string().optional(),
  seatIds: z.array(z.uuid()).min(1).max(20).optional(),
});

/** Refund breakdown for cancelling all or some seats, before the customer confirms. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/cancel/quote">) => {
    await rateLimit("cancel-quote", 60, 60);
    const { bookingId } = await ctx.params;
    const body = await parseJson(req, Body);
    const { allowed } = await canAccessBooking(bookingId, body.token);
    if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    return ok(await quoteBookingCancellation(bookingId, new Date(), body.seatIds));
  },
);
