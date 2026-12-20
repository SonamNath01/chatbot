import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import Razorpay from "razorpay";
import { BookingError } from "./errors";
import { hmac, safeEqual } from "./tickets";

export type GatewayName = "razorpay" | "test";

export const gatewayName = (): GatewayName =>
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? "razorpay" : "test";

/**
 * The keyless test gateway runs outside production unless ALLOW_TEST_GATEWAY=0, and in production only
 * with ALLOW_TEST_GATEWAY=1. Any Razorpay key turns it off, so half-set keys close payments instead.
 */
export function testGatewayEnabled() {
  if (process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_SECRET) return false;
  const flag = process.env.ALLOW_TEST_GATEWAY;
  return flag ? flag === "1" : process.env.NODE_ENV !== "production";
}

export function assertPaymentsAvailable() {
  if (gatewayName() === "test" && !testGatewayEnabled())
    throw new BookingError(
      "PAYMENT_INVALID",
      "Online payments aren't available right now. Please book at the box office.",
    );
}

let client: Razorpay | null = null;
const rzp = () =>
  (client ??= new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  }));

export async function createOrder(args: {
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
}) {
  assertPaymentsAvailable();
  if (gatewayName() === "test")
    return { id: `order_test_${randomBytes(9).toString("hex")}`, provider: "test" as const };
  const order = await rzp().orders.create({
    amount: args.amountPaise,
    currency: "INR",
    receipt: args.receipt.slice(0, 40),
    notes: args.notes,
  });
  return { id: order.id, provider: "razorpay" as const };
}

export async function createPaymentLink(args: {
  amountPaise: number;
  reference: string;
  description: string;
  contact?: string | null;
  email?: string | null;
  callbackUrl: string;
  expireBy: Date;
  notes: Record<string, string>;
}) {
  assertPaymentsAvailable();
  if (gatewayName() === "test") {
    const id = `plink_test_${randomBytes(16).toString("hex")}`;
    return { id, url: `${args.callbackUrl.split("/api/")[0]}/pay/test/${id}` };
  }
  const link = await rzp().paymentLink.create({
    amount: args.amountPaise,
    currency: "INR",
    reference_id: args.reference,
    description: args.description.slice(0, 2048),
    customer: { contact: args.contact ?? undefined, email: args.email ?? undefined },
    notify: { sms: false, email: false },
    callback_url: args.callbackUrl,
    callback_method: "get",
    expire_by: Math.floor(args.expireBy.getTime() / 1000),
    notes: args.notes,
  });
  return { id: link.id, url: link.short_url };
}

/** Verifies the checkout handler signature: HMAC(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  if (gatewayName() === "test")
    return testGatewayEnabled() && safeEqual(testSignature(orderId, paymentId), signature);
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return safeEqual(expected, signature);
}

export function verifyWebhookSignature(rawBody: string, signature: string | null) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}

/** Payment-link callback signature: HMAC(plink_id|reference_id|status|payment_id). */
export function verifyPaymentLinkSignature(p: {
  linkId: string;
  reference: string;
  status: string;
  paymentId: string;
  signature: string;
}) {
  if (gatewayName() === "test")
    return testGatewayEnabled() && safeEqual(testSignature(p.linkId, p.paymentId), p.signature);
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${p.linkId}|${p.reference}|${p.status}|${p.paymentId}`)
    .digest("hex");
  return safeEqual(expected, p.signature);
}

export const testSignature = (orderId: string, paymentId: string) =>
  hmac(`testpay.${orderId}.${paymentId}`);

export async function fetchPayment(paymentId: string) {
  if (gatewayName() === "test") return null;
  return rzp().payments.fetch(paymentId);
}

/** With manual capture a signed checkout payment can still be only authorised; tickets wait for the capture. */
export async function paymentCaptured(paymentId: string) {
  if (gatewayName() === "test") return true;
  const p = await rzp()
    .payments.fetch(paymentId)
    .catch(() => null);
  return p?.status === "captured";
}

export async function refundPayment(
  paymentId: string,
  amountPaise: number,
  notes: Record<string, string>,
) {
  if (gatewayName() === "test" || paymentId.startsWith("pay_test_"))
    return { id: `rfnd_test_${randomBytes(8).toString("hex")}`, status: "processed" as const };
  if (notes.refundKey) {
    const prior = await rzp().payments.fetchMultipleRefund(paymentId, { count: 100 });
    const hit = prior.items.find((x) => x.notes?.refundKey === notes.refundKey);
    if (hit)
      return {
        id: hit.id,
        status: (hit.status === "processed" ? "processed" : "processing") as
          "processed" | "processing",
      };
  }
  const r = await rzp().payments.refund(paymentId, { amount: amountPaise, speed: "normal", notes });
  return {
    id: r.id,
    status: (r.status === "processed" ? "processed" : "processing") as "processed" | "processing",
  };
}

/**
 * A UPI intent for one order: a single-use Razorpay UPI QR whose payment arrives as a
 * `qr_code.credited` webhook carrying the order id in notes. The test gateway has none, so a demo
 * never shows a scannable code that could send real money.
 */
export async function upiIntent(args: {
  orderId: string;
  amountPaise: number;
  note: string;
  payee: string;
}): Promise<{ uri: string | null; imageUrl: string | null }> {
  if (gatewayName() !== "razorpay") return { uri: null, imageUrl: null };
  const qr = await rzp().qrCode.create({
    type: "upi_qr",
    name: args.payee,
    usage: "single_use",
    fixed_amount: true,
    payment_amount: args.amountPaise,
    description: args.note.slice(0, 100),
    close_by: Math.floor(Date.now() / 1000) + 15 * 60,
    notes: { orderId: args.orderId },
  });
  const content = (qr as unknown as { image_content?: string }).image_content ?? null;
  return { uri: content?.startsWith("upi://") ? content : null, imageUrl: qr.image_url ?? null };
}

/** App-specific deep links so one tap opens GPay, PhonePe or Paytm with the amount filled in. */
export function upiAppLinks(uri: string) {
  const query = uri.slice(uri.indexOf("?"));
  return [
    { id: "gpay", name: "Google Pay", href: `tez://upi/pay${query}` },
    { id: "phonepe", name: "PhonePe", href: `phonepe://pay${query}` },
    { id: "paytm", name: "Paytm", href: `paytmmp://pay${query}` },
    { id: "any", name: "Any UPI app", href: uri },
  ];
}
