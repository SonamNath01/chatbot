import { canAccessBooking } from "@/lib/booking/access";
import { getBookingView } from "@/lib/booking/lookup";
import { quoteBookingCancellation } from "@/lib/booking/refunds";
import { signBookingView, ticketQrDataUrl } from "@/lib/booking/tickets";
import { HttpError, ok, route } from "@/lib/http";

export const GET = route(async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]">) => {
  const { bookingId } = await ctx.params;
  const token = new URL(req.url).searchParams.get("t");
  const { allowed, view: canView } = await canAccessBooking(bookingId, token);
  if (!canView) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const view = await getBookingView(bookingId);
  if (!view) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const [qr, cancellation] = await Promise.all([
    view.status === "paid" || view.status === "checked_in"
      ? ticketQrDataUrl(view.id, view.code)
      : null,
    quoteBookingCancellation(bookingId),
  ]);
  if (!allowed)
    return ok(
      {
        booking: {
          ...view,
          contact: { phone: null, email: null, name: view.contact.name },
          payment: view.payment && {
            provider: view.payment.provider,
            status: view.payment.status,
            method: view.payment.method,
            providerPaymentId: null,
            paymentLinkUrl: null,
            orderId: null,
          },
          refund: view.refund && { ...view.refund, reference: null },
          changes: view.changes.map((c) => ({ ...c, reference: null })),
          extras: { ...view.extras, business: null },
          orders: [],
        },
        qrDataUrl: qr,
        cancellation,
        viewOnly: true,
      },
      { headers: { "cache-control": "no-store" } },
    );
  return ok(
    { booking: view, qrDataUrl: qr, cancellation, shareToken: signBookingView(bookingId) },
    { headers: { "cache-control": "no-store" } },
  );
});
