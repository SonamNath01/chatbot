import { cancelPass, startOrder } from "@/lib/account/orders";
import { requirePhone } from "@/lib/account/session";
import { HttpError, ok, rateLimit, route } from "@/lib/http";

/** Start (or renew) a month of Max Pass through the normal gateway. */
export const POST = route(async () => {
  const phone = await requirePhone();
  await rateLimit("me-pass", 10, 3600, phone);
  return ok(await startOrder(phone, "pass", {}));
});

/** Stop renewal; member prices last until the paid month ends. */
export const DELETE = route(async () => {
  const p = await cancelPass(await requirePhone());
  if (!p) throw new HttpError(409, "NO_PASS", "There's no active Max Pass to cancel.");
  return ok({ pass: p.pass });
});
