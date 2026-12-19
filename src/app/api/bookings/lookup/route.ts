import { z } from "zod";
import { findBookingByCodeAndContact } from "@/lib/booking/lookup";
import { signBookingAccess } from "@/lib/booking/tickets";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ code: z.string().trim().min(4).max(16), contact: z.string().trim().min(5).max(200) });

/** Guest look-up: booking ID + the phone/email used to book. Returns an access token on match. */
export const POST = route(async (req: Request) => {
  await rateLimit("lookup", 8, 60);
  const { code, contact } = await parseJson(req, Body);
  const b = await findBookingByCodeAndContact(code, contact);
  if (!b) throw new HttpError(404, "NOT_FOUND", "No booking matches that ID and phone number.");
  return ok({ bookingId: b.id, accessToken: signBookingAccess(b.id) });
});
