import { getAccountSettings } from "@/lib/account/config";
import { balances } from "@/lib/account/ledger";
import { requirePhone } from "@/lib/account/session";
import { ok, route } from "@/lib/http";

/** Points and wallet for the checkout redeem panel. 401 when the browser isn't signed in. */
export const GET = route(async () => {
  const phone = await requirePhone();
  const [b, s] = await Promise.all([balances(phone), getAccountSettings()]);
  return ok({ ...b, pointValuePaise: s.club.pointValuePaise });
});
