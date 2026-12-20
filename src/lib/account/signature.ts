import { createHmac } from "node:crypto";
import { safeEqual } from "@/lib/booking/tickets";

/** `sha256=<hex HMAC-SHA256 of the raw body>`, the shape POS, Meta and RCS webhooks all use. */
export function verifySha256(raw: string, header: string | null, secret: string | undefined) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  return safeEqual(header.slice(7), createHmac("sha256", secret).update(raw).digest("hex"));
}

export function signSha256(raw: string, secret: string) {
  return `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
}
