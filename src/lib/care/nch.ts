import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Category } from "./rules";

/**
 * Inbound shape we expect from the National Consumer Helpline convergence feed. The real field names
 * come with onboarding; only this mapping changes then.
 */
export const NchComplaint = z.object({
  docketNumber: z.string().trim().min(3).max(60),
  complainantName: z.string().trim().max(120).optional(),
  mobile: z.string().trim().max(20).optional(),
  email: z.email().max(200).optional(),
  natureOfComplaint: z.string().trim().max(200).default(""),
  description: z.string().trim().min(5).max(5000),
  bookingId: z.string().trim().max(20).optional(),
});
export type NchComplaint = z.infer<typeof NchComplaint>;

/** `x-nch-signature: sha256=<hex HMAC-SHA256 of the raw body>` with NCH_WEBHOOK_SECRET. */
export function verifyNchSignature(raw: string, header: string | null, secret: string | undefined) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}

const MAP: [RegExp, Category][] = [
  [/refund/i, "refund"],
  [/payment|debited|deducted|upi|card/i, "payment"],
  [/harass|unsafe|safety|assault/i, "safety"],
  [/privacy|data|spam/i, "privacy"],
  [/food|beverage|f&b|snack|popcorn|samosa|nacho|coffee|drink|khana|nasto/i, "food"],
  [/clean|hygiene|dirty/i, "cleanliness"],
  [/sound|audio|picture|screen|projection/i, "sound_picture"],
  [/wheelchair|accessib|disab/i, "accessibility"],
  [/staff|behaviour|behavior|rude/i, "staff"],
  [/ticket|booking|seat|show/i, "booking"],
];

export const guessCategory = (text: string): Category =>
  MAP.find(([re]) => re.test(text))?.[1] ?? "other";
export const nchCategory = (c: NchComplaint) =>
  guessCategory(`${c.natureOfComplaint} ${c.description}`);
