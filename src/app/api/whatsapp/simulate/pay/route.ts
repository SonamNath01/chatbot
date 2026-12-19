import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { adminRoute } from "@/lib/admin/guard";
import { fulfilPayment, markPaymentFailed } from "@/lib/booking/fulfil";
import { testGatewayEnabled } from "@/lib/booking/gateway";
import { HttpError, parseJson } from "@/lib/http";
import { audit } from "@/lib/staff";
import { isSimulated } from "@/lib/whatsapp/outbound";

const Body = z.object({ url: z.string().url().max(500), outcome: z.enum(["success", "failure"]) });

/** Built-in test gateway for payment links opened inside the simulator. */
export const POST = adminRoute("inbox", async (staff, req) => {
  if (!testGatewayEnabled())
    throw new HttpError(404, "NOT_FOUND", "Live Razorpay is configured; open the link instead.");
  const { url, outcome } = await parseJson(req, Body);
  const payment = await db.query.payments.findFirst({
    where: eq(schema.payments.paymentLinkUrl, url),
  });
  const booking =
    payment &&
    (await db.query.bookings.findFirst({ where: eq(schema.bookings.id, payment.bookingId) }));
  const conv = booking?.conversationId
    ? await db.query.conversations.findFirst({
        where: eq(schema.conversations.id, booking.conversationId),
      })
    : null;
  if (!payment || !booking || !isSimulated(conv))
    throw new HttpError(404, "UNKNOWN_LINK", "That payment link isn't from a simulator chat.");
  await audit(staff, `whatsapp.simulate.pay_${outcome}`, "booking", booking.id);
  if (outcome === "failure") {
    await markPaymentFailed(payment.providerOrderId, "Test card declined");
    return Response.json({ status: "failed" });
  }
  const r = await fulfilPayment({
    orderId: payment.providerOrderId,
    providerPaymentId: `pay_test_${randomBytes(8).toString("hex")}`,
    method: "payment_link",
  });
  return Response.json({ status: r.status, code: booking.code });
});
