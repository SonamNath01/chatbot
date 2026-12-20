import { z } from "zod";
import { ensureProfile, updateProfile } from "@/lib/account/profile";
import { requirePhone } from "@/lib/account/session";
import { ok, parseJson, rateLimit, route } from "@/lib/http";

/** Browser push services only, so the server never posts to an address a customer picked. */
const PUSH_HOST =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(web\.push|[\w-]+\.push)\.apple\.com|[\w-]+\.notify\.windows\.com)$/;

const Sub = z.object({
  endpoint: z
    .url()
    .startsWith("https://")
    .max(1000)
    .refine(
      (u) => PUSH_HOST.test(new URL(u).hostname) && !new URL(u).port,
      "Unknown push service.",
    ),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

/** The VAPID public key for `pushManager.subscribe`; null when push isn't configured. */
export const GET = route(async () => ok({ publicKey: process.env.VAPID_PUBLIC_KEY || null }));

export const POST = route(async (req: Request) => {
  const phone = await requirePhone();
  await rateLimit("me-push", 20, 3600, phone);
  const sub = await parseJson(req, Sub);
  const p = await ensureProfile(phone);
  const push = [...p.push.filter((s) => s.endpoint !== sub.endpoint), sub].slice(-5);
  await updateProfile(phone, { push });
  return ok({ subscribed: push.length });
});

export const DELETE = route(async (req: Request) => {
  const phone = await requirePhone();
  const { endpoint } = await parseJson(req, Sub.pick({ endpoint: true }));
  const p = await ensureProfile(phone);
  await updateProfile(phone, { push: p.push.filter((s) => s.endpoint !== endpoint) });
  return ok({ subscribed: p.push.length - 1 });
});
