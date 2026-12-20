import { signOut } from "@/lib/account/session";
import { getSessionId, ok, route } from "@/lib/http";

/** Signs this browser out of My Max (sign-in is the booking OTP at /api/booking-otp/*). */
export const DELETE = route(async () => {
  await signOut(await getSessionId());
  return ok({ signedOut: true });
});
