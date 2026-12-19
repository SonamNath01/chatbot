import { canAccessBooking } from "@/lib/booking/access";
import { getBookingView } from "@/lib/booking/lookup";
import { quoteBookingCancellation } from "@/lib/booking/refunds";
import { ticketQrDataUrl } from "@/lib/booking/tickets";
import { HttpError, ok, route } from "@/lib/http";

export const GET = route(async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]">) => {
  const { bookingId } = await ctx.params;
  const token = new URL(req.url).searchParams.get("t");
  const { allowed } = await canAccessBooking(bookingId, token);
  if (!allowed) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const view = await getBookingView(bookingId);
  if (!view) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const [qr, cancellation] = await Promise.all([
    view.status === "paid" || view.status === "checked_in"
      ? ticketQrDataUrl(view.id, view.code)
      : null,
    quoteBookingCancellation(bookingId),
  ]);
  return ok(
    { booking: view, qrDataUrl: qr, cancellation },
    { headers: { "cache-control": "no-store" } },
  );
});
