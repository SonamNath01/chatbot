import { canAccessBooking } from "@/lib/booking/access";
import { invoiceLines } from "@/lib/booking/invoice";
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
    const settings = await getBookingSettings();
    const extraPaid = view.changes.reduce((s, c) => s + c.chargePaise, 0);
    return ok(
      {
        number: `MXI/${view.serial.split("·").slice(1).join("/")}`,
        date: view.paidAt,
        seller: settings.invoice,
        buyer: {
          name: view.contact.name,
          business: view.extras.business,
          email: view.contact.email,
          phone: view.contact.phone ? `+91 •••••${view.contact.phone.slice(-5)}` : null,
        },
        booking: {
          code: view.code,
          film: view.film.title,
          cinema: view.cinema.name,
          address: view.cinema.address,
          startsAt: view.show.startsAt,
          screen: view.show.screenName,
          seats: view.seats.map((s) => s.label),
        },
        ...invoiceLines(view.breakdown, settings.invoice, settings.taxes),
        extraPaidPaise: extraPaid,
        credits: view.breakdown.credits ?? [],
        status: view.status,
      },
      { headers: { "cache-control": "no-store" } },
    );
  },
);
