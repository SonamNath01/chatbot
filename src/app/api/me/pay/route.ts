import { randomBytes } from "node:crypto";
import { z } from "zod";
import { completeOrder, failOrder } from "@/lib/account/orders";
import { currentPhone } from "@/lib/account/session";
import { pkey } from "@/lib/account/profile";
import {
  paymentCaptured,
  testGatewayEnabled,
  verifyCheckoutSignature,
} from "@/lib/booking/gateway";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.union([
  z.object({
    razorpay_order_id: z.string().max(100),
    razorpay_payment_id: z.string().max(100),
    razorpay_signature: z.string().max(200),
  }),
  z.object({
    orderId: z.string().startsWith("order_test_").max(100),
    outcome: z.enum(["success", "failure"]),
  }),
  z.object({ orderId: z.string().max(100), failed: z.literal(true) }),
]);

/** Completes a gift card or Max Pass payment: Razorpay Checkout signature, or the keyless test gateway. */
export const POST = route(async (req: Request) => {
  await rateLimit("me-pay", 20, 60);
  const body = await parseJson(req, Body);
  if ("failed" in body || ("outcome" in body && body.outcome === "failure")) {
    const phone = await currentPhone();
    if (phone) await failOrder(body.orderId, pkey(phone));
    return ok({ status: "failed" });
  }
  if ("outcome" in body) {
    if (!testGatewayEnabled()) throw new HttpError(404, "NOT_FOUND", "Not found");
    const r = await completeOrder(body.orderId, `pay_test_${randomBytes(8).toString("hex")}`);
    if (!r) throw new HttpError(404, "UNKNOWN_ORDER", "We couldn't find that order.");
    return ok({ status: "paid", ...r });
  }
  if (
    !verifyCheckoutSignature(
      body.razorpay_order_id,
      body.razorpay_payment_id,
      body.razorpay_signature,
    )
  )
    throw new HttpError(400, "BAD_SIGNATURE", "We couldn't verify that payment.");
  if (!(await paymentCaptured(body.razorpay_payment_id))) return ok({ status: "processing" });
  const r = await completeOrder(body.razorpay_order_id, body.razorpay_payment_id);
  if (!r) throw new HttpError(404, "UNKNOWN_ORDER", "We couldn't find that order.");
  return ok({ status: "paid", ...r });
});
