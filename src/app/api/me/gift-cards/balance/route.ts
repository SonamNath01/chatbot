import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { normaliseGiftCode } from "@/lib/account/codes";
import { balance } from "@/lib/account/ledger";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

/** Gift card balance. Codes are long and random, and look-ups are throttled per browser and per IP. */
export const POST = route(async (req: Request) => {
  await rateLimit("gift-balance", 10, 600, await getSessionId());
  await rateLimit("gift-balance-ip", 30, 600);
  const { code: raw } = await parseJson(req, z.object({ code: z.string().max(40) }));
  const code = normaliseGiftCode(raw);
  const known =
    code && (await db.query.accountLedger.findFirst({ where: eq(schema.accountLedger.ref, code) }));
  if (!code || !known) throw new HttpError(404, "NOT_FOUND", "We couldn't find that gift card.");
  return ok({ code, balancePaise: Math.max(0, await balance("gift_card", code)) });
});
