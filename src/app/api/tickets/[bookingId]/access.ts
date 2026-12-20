import "server-only";
import { canAccessBooking } from "@/lib/booking/access";
import { getBookingView } from "@/lib/booking/lookup";
import { HttpError, rateLimit } from "@/lib/http";

/** Same access rules as GET /api/bookings/:id, and only for tickets that admit someone. */
export async function ticketView(req: Request, bookingId: string) {
  await rateLimit("ticket-file", 30, 60);
  if (!/^[0-9a-f-]{36}$/i.test(bookingId))
    throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const { view: canView } = await canAccessBooking(
    bookingId,
    new URL(req.url).searchParams.get("t"),
  );
  if (!canView) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const view = await getBookingView(bookingId);
  if (!view) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  if (view.status !== "paid" && view.status !== "checked_in")
    throw new HttpError(409, "INVALID_STATE", "This booking has no valid ticket.");
  return view;
}

export const istLabel = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts }).format(new Date(iso));
