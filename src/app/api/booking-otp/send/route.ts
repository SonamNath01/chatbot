import { z } from "zod";
import { sendBookingOtp } from "@/lib/booking/otp";
import { IndianMobile } from "@/lib/booking/schemas";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ phone: IndianMobile });

export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  const { phone } = await parseJson(req, Body);
  await rateLimit("booking-otp-send", 3, 600, phone);
  await rateLimit("booking-otp-send-ip", 10, 3600);
  return ok(await sendBookingOtp(phone, sessionId));
});
