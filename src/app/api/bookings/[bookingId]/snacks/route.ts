import { z } from "zod";
import { canAccessBooking } from "@/lib/booking/access";
import { createSnackOrder } from "@/lib/booking/orders";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  token: z.string().optional(),
  items: z
    .array(z.object({ itemId: z.uuid(), qty: z.number().int().min(0).max(10) }))
    .min(1)
    .max(20),
});

/** Interval snacks ordered from the ticket, paid on their own order. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/snacks">) => {
    const { bookingId } = await ctx.params;
    const body = await parseJson(req, Body);
    const { allowed } = await canAccessBooking(bookingId, body.token);
    if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    await rateLimit("snacks", 10, 300, bookingId);
    return ok(await createSnackOrder({ bookingId, items: body.items }));
  },
);
