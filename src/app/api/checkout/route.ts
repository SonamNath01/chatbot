import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { createBooking, normalisePhone } from "@/lib/booking/checkout";
import { createSplitShares } from "@/lib/booking/orders";
import { isPhoneVerified, otpDeliverable } from "@/lib/booking/otp";
import { CheckoutSchema } from "@/lib/booking/schemas";
import { getBookingSettings } from "@/lib/booking/settings";
import { signBookingAccess } from "@/lib/booking/tickets";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";
import { z } from "zod";

const Body = CheckoutSchema.extend({ shares: z.number().int().min(2).max(20).optional() });

/** Creates a pending booking + payment order for the session's held seats. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("checkout", 10, 60, sessionId);
  const body = await parseJson(req, Body);
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  const phone = normalisePhone(body.contact?.phone);
  const settings = await getBookingSettings();
  if (!phone && (body.payMode === "counter" || body.payMode === "split"))
    throw new HttpError(
      422,
      "PHONE_REQUIRED",
      "Add your mobile number to reserve now and pay later.",
    );
  if (phone && settings.otpRequired && otpDeliverable()) {
    const own =
      session?.user.phoneNumberVerified &&
      normalisePhone(session.user.phoneNumber as string | undefined) === phone;
    if (!own && !(await isPhoneVerified(phone, sessionId)))
      throw new HttpError(403, "OTP_REQUIRED", "Verify your mobile number to continue.");
  }
  if (phone) await rateLimit("checkout-mobile", 20, 3600, phone);
  const created = await createBooking({
    ...body,
    contact: { ...body.contact, email: body.contact?.email || null },
    sessionId,
    channel: "web",
    userId: session?.user.id ?? null,
    payMode: body.payMode ?? "online",
  });
  const shares =
    body.payMode === "split" ? await createSplitShares(created.bookingId, body.shares ?? 2) : [];
  return ok({
    ...created,
    accessToken: signBookingAccess(created.bookingId),
    shares: shares.map((s) => s.id),
  });
});
