import { z } from "zod";
import { claimReferral } from "@/lib/account/referral";
import { requirePhone } from "@/lib/account/session";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const MESSAGES = {
  already: "You've already used a friend's code.",
  unknown: "We couldn't find that code.",
  not_new: "Friend codes are for your first booking, and you've booked with us before.",
} as const;

/** Links a friend's referral code before the first booking. */
export const POST = route(async (req: Request) => {
  const phone = await requirePhone();
  await rateLimit("me-refer", 10, 3600, phone);
  const { code } = await parseJson(req, z.object({ code: z.string().trim().min(4).max(16) }));
  const r = await claimReferral(phone, code);
  if (r !== "ok") throw new HttpError(409, r.toUpperCase(), MESSAGES[r]);
  return ok({ linked: true });
});
