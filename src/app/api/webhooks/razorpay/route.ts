import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { fulfilPayment, markPaymentFailed } from "@/lib/booking/fulfil";
import { verifyWebhookSignature } from "@/lib/booking/gateway";
import { applyRefundWebhook } from "@/lib/booking/refunds";
import { completeOrder, failOrder } from "@/lib/account/orders";

type Entity = {
  id: string;
  order_id?: string;
  method?: string;
  error_description?: string;
  payment_id?: string;
  reference_id?: string;
};
type Payload = {
  event: string;
  payload: {
    payment?: { entity: Entity };
    refund?: { entity: Entity };
    payment_link?: { entity: Entity & { reference_id?: string } };
    qr_code?: { entity: Entity & { notes?: { orderId?: string } } };
  };
};

/** Razorpay webhooks: signature-verified, de-duplicated by event id, and idempotent. A failed event is un-claimed so the retry runs. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature")))
    return new Response("invalid signature", { status: 400 });
  const eventId = req.headers.get("x-razorpay-event-id");
  const body = JSON.parse(raw) as Payload;
  if (eventId) {
    const inserted = await db
      .insert(schema.webhookEvents)
      .values({ id: eventId, source: "razorpay", type: body.event, payload: body })
      .onConflictDoNothing()
      .returning();
    if (!inserted.length) return Response.json({ ok: true, duplicate: true });
  }
  try {
    await handle(body);
  } catch (e) {
    if (eventId) await db.delete(schema.webhookEvents).where(eq(schema.webhookEvents.id, eventId));
    throw e;
  }
  return Response.json({ ok: true });
}

async function handle(body: Payload) {
  const pay = body.payload.payment?.entity;
  switch (body.event) {
    case "payment.captured":
    case "order.paid": {
      if (pay?.order_id) {
        const r = await fulfilPayment({
          orderId: pay.order_id,
          providerPaymentId: pay.id,
          method: pay.method ?? null,
          raw: pay,
        });
        if (r.status === "unknown_order") await completeOrder(pay.order_id, pay.id);
      }
      break;
    }
    case "payment_link.paid": {
      const link = body.payload.payment_link?.entity;
      if (link && pay) {
        const p = await db.query.payments.findFirst({
          where: eq(schema.payments.paymentLinkId, link.id),
        });
        if (p)
          await fulfilPayment({
            orderId: p.providerOrderId,
            providerPaymentId: pay.id,
            method: pay.method ?? "payment_link",
            raw: pay,
          });
      }
      break;
    }
    case "qr_code.credited": {
      const orderId = body.payload.qr_code?.entity.notes?.orderId;
      if (orderId && pay)
        await fulfilPayment({ orderId, providerPaymentId: pay.id, method: "upi", raw: pay });
      break;
    }
    case "payment.failed":
      if (pay?.order_id) {
        await markPaymentFailed(pay.order_id, pay.error_description ?? "failed");
        await failOrder(pay.order_id);
      }
      break;
    case "refund.processed":
    case "refund.failed": {
      const r = body.payload.refund?.entity;
      if (r)
        await applyRefundWebhook(r.id, body.event === "refund.processed" ? "processed" : "failed");
      break;
    }
  }
}
