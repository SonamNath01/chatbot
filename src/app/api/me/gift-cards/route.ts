import { z } from "zod";
import { startOrder } from "@/lib/account/orders";
import { requirePhone } from "@/lib/account/session";
import { IndianMobile } from "@/lib/booking/schemas";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  amountPaise: z.number().int().min(25000).max(1000000),
  toPhone: IndianMobile.optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  toEmail: z
    .email()
    .max(200)
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  toName: z.string().trim().max(60).optional().nullable(),
  fromName: z.string().trim().max(60).optional().nullable(),
  message: z.string().trim().max(200).optional().nullable(),
  language: z.enum(["en", "hi", "gu"]).default("en"),
});

/** Buy a gift card: opens a normal gateway order; the code is issued when payment completes. */
export const POST = route(async (req: Request) => {
  const phone = await requirePhone();
  await rateLimit("me-gift-buy", 10, 3600, phone);
  const body = await parseJson(req, Body);
  if (body.amountPaise % 100) throw new HttpError(422, "INVALID_INPUT", "Use whole rupees.");
  return ok(await startOrder(phone, "gift_card", body));
});
