import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { verifyPaymentLinkSignature } from "@/lib/booking/gateway";
import { signBookingAccess } from "@/lib/booking/tickets";

/** Razorpay payment-link redirect (used by WhatsApp bookings). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const p = {
    paymentId: u.searchParams.get("razorpay_payment_id") ?? "",
    linkId: u.searchParams.get("razorpay_payment_link_id") ?? "",
    reference: u.searchParams.get("razorpay_payment_link_reference_id") ?? "",
    status: u.searchParams.get("razorpay_payment_link_status") ?? "",
    signature: u.searchParams.get("razorpay_signature") ?? "",
  };
  const base = process.env.NEXT_PUBLIC_APP_URL ?? u.origin;
  if (!verifyPaymentLinkSignature(p) || p.status !== "paid")
    return NextResponse.redirect(`${base}/bookings/lookup?payment=failed`);
  const payment = await db.query.payments.findFirst({
    where: eq(schema.payments.paymentLinkId, p.linkId),
  });
  if (!payment) return NextResponse.redirect(`${base}/bookings/lookup?payment=unknown`);
  const r = await fulfilPayment({
    orderId: payment.providerOrderId,
    providerPaymentId: p.paymentId,
    method: "payment_link",
  });
  if (r.status === "unknown_order")
    return NextResponse.redirect(`${base}/bookings/lookup?payment=unknown`);
  return NextResponse.redirect(
    `${base}/bookings/${r.bookingId}?t=${signBookingAccess(r.bookingId)}&from=whatsapp`,
  );
}
