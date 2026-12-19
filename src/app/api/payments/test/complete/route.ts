import { randomBytes } from "node:crypto";
import { z } from "zod";
import { fulfilPayment, markPaymentFailed } from "@/lib/booking/fulfil";
import { testGatewayEnabled } from "@/lib/booking/gateway";
import { isShareOrder } from "@/lib/booking/orders";
import { signBookingAccess } from "@/lib/booking/tickets";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  orderId: z.string().startsWith("order_test_"),
  outcome: z.enum(["success", "failure"]).default("success"),
});

/** The built-in test gateway used when Razorpay keys are not configured. Disabled when Razorpay is live. */
export const POST = route(async (req: Request) => {
  if (!testGatewayEnabled()) throw new HttpError(404, "NOT_FOUND", "Not found");
  await rateLimit("pay-test", 20, 60);
  const { orderId, outcome } = await parseJson(req, Body);
  if (outcome === "failure") {
    const p = await markPaymentFailed(orderId, "Test card declined");
    return ok({ status: "failed", attempts: p?.attempts ?? 0 });
  }
  const r = await fulfilPayment({
    orderId,
    providerPaymentId: `pay_test_${randomBytes(8).toString("hex")}`,
    method: "test",
  });
  if (r.status === "unknown_order")
    throw new HttpError(404, "UNKNOWN_ORDER", "We couldn't find that order.");
  if (await isShareOrder(orderId)) return ok({ status: r.status });
  return ok({ ...r, accessToken: signBookingAccess(r.bookingId) });
});
