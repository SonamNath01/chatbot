import { z } from "zod";
import { sendToFriend } from "@/lib/account/bookings";
import { requirePhone } from "@/lib/account/session";
import { IndianMobile } from "@/lib/booking/schemas";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  phone: IndianMobile,
  name: z.string().trim().max(60).optional(),
  from: z.string().trim().max(60).optional(),
});

/** Book for someone else: the ticket goes to a friend's WhatsApp. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/me/bookings/[bookingId]/send">) => {
    const owner = await requirePhone();
    await rateLimit("me-send-ticket", 10, 3600, owner);
    const { bookingId } = await ctx.params;
    if (!z.uuid().safeParse(bookingId).success) throw new HttpError(404, "NOT_FOUND", "Not found");
    const body = await parseJson(req, Body);
    const r = await sendToFriend(owner, bookingId, body);
    return ok({ sent: !!r, channels: r ?? {} });
  },
);
