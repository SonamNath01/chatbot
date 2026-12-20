import { z } from "zod";
import { capCodeGuessesPerDay } from "@/lib/auth";
import { verifyBookingOtp } from "@/lib/booking/otp";
import { IndianMobile } from "@/lib/booking/schemas";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  phone: IndianMobile,
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  const { phone, code } = await parseJson(req, Body);
  await rateLimit("booking-otp-verify", 10, 900, phone);
  await capCodeGuessesPerDay(phone);
  const r = await verifyBookingOtp(phone, sessionId, code);
  if (r === "wrong") throw new HttpError(422, "OTP_WRONG", "That code didn't match.");
  if (r === "expired")
    throw new HttpError(410, "OTP_EXPIRED", "That code has expired. Send a new one.");
  return ok({ verified: true });
});
