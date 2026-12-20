import { z } from "zod";
import { normalisePhone } from "@/lib/booking/checkout";
import { sendParentOtp, verifyParentOtp } from "@/lib/care/consent";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), phone: z.string().trim().min(10).max(20) }),
  z.object({ action: z.literal("verify"), id: z.uuid(), code: z.string().regex(/^\d{6}$/) }),
]);

/** Parent or guardian OTP for an under-18 customer's consent. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  const body = await parseJson(req, Body);
  if (body.action === "send") {
    const phone = normalisePhone(body.phone);
    if (!phone) throw new HttpError(422, "INVALID_PHONE", "Enter a 10-digit mobile number.");
    await rateLimit("parent-otp-send", 3, 900, sessionId);
    await rateLimit("parent-otp-phone", 3, 900, phone);
    await rateLimit("parent-otp-ip", 10, 3600);
    const sent = await sendParentOtp(sessionId, phone).catch(() => null);
    if (!sent) throw new HttpError(503, "OTP_UNAVAILABLE", "We can't send a code right now.");
    return ok(sent);
  }
  await rateLimit("parent-otp-verify", 10, 900, sessionId);
  const result = await verifyParentOtp(sessionId, body.id, body.code);
  if (result !== "ok")
    throw new HttpError(
      result === "wrong" ? 422 : 410,
      result.toUpperCase(),
      "That code didn't work.",
    );
  return ok({ ok: true });
});
