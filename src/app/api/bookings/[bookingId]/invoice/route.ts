import { canAccessBooking } from "@/lib/booking/access";
import { invoiceDoc } from "@/lib/booking/invoice";
import { getBookingView } from "@/lib/booking/lookup";
import { getBookingSettings } from "@/lib/booking/settings";
import { HttpError, ok, route } from "@/lib/http";

/** GST tax invoice data for a paid booking. */
export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/invoice">) => {
    const { bookingId } = await ctx.params;
    const { allowed } = await canAccessBooking(bookingId, new URL(req.url).searchParams.get("t"));
    if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    const view = await getBookingView(bookingId);
    if (!view || !view.paidAt)
      throw new HttpError(404, "NOT_FOUND", "There's no invoice for an unpaid booking.");
    return ok(invoiceDoc(view, await getBookingSettings()), {
      headers: { "cache-control": "no-store" },
    });
  },
);
