import { z } from "zod";
import { canPayOrder } from "@/lib/booking/access";
import { fulfilPayment, markPaymentFailed } from "@/lib/booking/fulfil";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { paymentCaptured, verifyCheckoutSignature } from "@/lib/booking/gateway";
import { isShareOrder } from "@/lib/booking/orders";
import { signBookingAccess } from "@/lib/booking/tickets";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.union([
  z.object({
    razorpay_order_id: z.string(),
    razorpay_payment_id: z.string(),
    razorpay_signature: z.string(),
  }),
  z.object({
    failed: z.literal(true),
    orderId: z.string().max(100),
    reason: z.string().max(500),
    token: z.string().max(400).optional(),
  }),
]);

/** Razorpay Checkout success/failure handler from the browser. The webhook is the backstop. */
export const POST = route(async (req: Request) => {
  await rateLimit("pay-verify", 20, 60);
  const body = await parseJson(req, Body);
  if ("failed" in body) {
    const { allowed } = await canPayOrder(body.orderId, body.token);
    const p = allowed ? await markPaymentFailed(body.orderId, body.reason) : null;
    return ok({ status: "failed", attempts: p?.attempts ?? 0 });
  }
  if (
    !verifyCheckoutSignature(
      body.razorpay_order_id,
      body.razorpay_payment_id,
      body.razorpay_signature,
    )
  )
    throw new HttpError(400, "BAD_SIGNATURE", "We couldn't verify that payment.");
  if (!(await paymentCaptured(body.razorpay_payment_id))) {
    const p = await db.query.payments.findFirst({
      where: eq(schema.payments.providerOrderId, body.razorpay_order_id),
    });
    return ok(
      p
        ? {
            status: "processing",
            bookingId: p.bookingId,
            accessToken: signBookingAccess(p.bookingId),
          }
        : { status: "processing" },
    );
  }
  const r = await fulfilPayment({
    orderId: body.razorpay_order_id,
    providerPaymentId: body.razorpay_payment_id,
  });
  if (r.status === "unknown_order")
    throw new HttpError(404, "UNKNOWN_ORDER", "We couldn't find that order.");
  if (await isShareOrder(body.razorpay_order_id)) return ok({ status: r.status });
  return ok({ ...r, accessToken: signBookingAccess(r.bookingId) });
});
