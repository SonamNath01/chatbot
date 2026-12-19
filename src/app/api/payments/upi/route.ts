import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { z } from "zod";
import { db, schema } from "@/db";
import { canPayOrder } from "@/lib/booking/access";
import { upiAppLinks, upiIntent } from "@/lib/booking/gateway";
import { getBookingSettings } from "@/lib/booking/settings";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  orderId: z.string().min(6).max(80),
  token: z.string().max(200).optional(),
});

/** UPI intent for an order: app deep links for phones and a QR for desktops. */
export const POST = route(async (req: Request) => {
  await rateLimit("pay-upi", 20, 60);
  const { orderId, token } = await parseJson(req, Body);
  const { bookingId, allowed } = await canPayOrder(orderId, token);
  if (!allowed || !bookingId) throw new HttpError(404, "NOT_FOUND", "Order not found.");
  const [booking, extra, pay, settings] = await Promise.all([
    db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) }),
    db.query.bookingOrders.findFirst({ where: eq(schema.bookingOrders.providerOrderId, orderId) }),
    db.query.payments.findFirst({ where: eq(schema.payments.providerOrderId, orderId) }),
    getBookingSettings(),
  ]);
  const amountPaise = extra?.amountPaise ?? pay?.amountPaise;
  if (!booking || !amountPaise || pay?.provider === "counter")
    throw new HttpError(404, "NOT_FOUND", "Order not found.");
  const intent = await upiIntent({
    orderId,
    amountPaise,
    note: `Max Cinema ${booking.code}`,
    ...settings.upi,
  });
  const qrSvg = intent.uri
    ? await QRCode.toString(intent.uri, {
        type: "svg",
        errorCorrectionLevel: "M",
        margin: 1,
        color: { dark: "#111110", light: "#FFFFFF" },
      })
    : null;
  return ok(
    {
      amountPaise,
      uri: intent.uri,
      apps: intent.uri ? upiAppLinks(intent.uri) : [],
      qrSvg,
      imageUrl: intent.imageUrl,
      payee: settings.upi.payee,
    },
    { headers: { "cache-control": "no-store" } },
  );
});
