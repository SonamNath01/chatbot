import { z } from "zod";
import { canAccessBooking } from "@/lib/booking/access";
import { changeBooking, quoteChange } from "@/lib/booking/changes";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  token: z.string().optional(),
  toShowId: z.uuid(),
  confirm: z.boolean().default(false),
});

/** Quote (confirm: false) or apply (confirm: true) a move to the seats this session holds on another show. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/change">) => {
    const { bookingId } = await ctx.params;
    await rateLimit("change", 30, 60);
    const body = await parseJson(req, Body);
    const { allowed } = await canAccessBooking(bookingId, body.token);
    if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    const sessionId = await getSessionId();
    if (!body.confirm)
      return ok(await quoteChange({ bookingId, sessionId, toShowId: body.toShowId }));
    return ok(
      await changeBooking({
        bookingId,
        sessionId,
        toShowId: body.toShowId,
        initiatedBy: "customer",
      }),
    );
  },
);
