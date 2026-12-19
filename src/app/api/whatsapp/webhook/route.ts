import { after } from "next/server";
import { safeEqual } from "@/lib/booking/tickets";
import { verifySignature } from "@/lib/whatsapp/inbound";
import { processWebhook } from "@/lib/whatsapp/pipeline";

export const maxDuration = 60;

/** Meta's subscription handshake. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  const token = q.get("hub.verify_token") ?? "";
  if (q.get("hub.mode") === "subscribe" && expected && safeEqual(token, expected))
    return new Response(q.get("hub.challenge") ?? "", {
      headers: { "content-type": "text/plain" },
    });
  return new Response("Forbidden", { status: 403 });
}

/** Verifies the signature over the raw body, acknowledges at once, and runs the bot after the response. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (
    !verifySignature(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)
  )
    return new Response("Invalid signature", { status: 401 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  after(() => processWebhook(body));
  return new Response("OK");
}
