import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getBookingView, listBookingsForContact } from "@/lib/booking/lookup";
import { HttpError, ok, route } from "@/lib/http";

export const GET = route(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to see your bookings.");
  const rows = await listBookingsForContact({
    userId: session.user.id,
    phone: session.user.phoneNumberVerified ? (session.user.phoneNumber as string | null) : null,
    email: session.user.emailVerified && !session.user.email.endsWith("@phone.interval.local") ? session.user.email : null,
  });
  const views = (await Promise.all(rows.map((r) => getBookingView(r.id)))).filter(Boolean);
  return ok({ bookings: views });
});
