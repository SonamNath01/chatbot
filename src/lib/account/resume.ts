import "server-only";
import { hmac, safeEqual } from "@/lib/booking/tickets";

const TTL_SECONDS = 24 * 3600;
export const RESUME_PATTERN =
  /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d{10})\.([A-Za-z0-9_-]{22})\b/i;

/** Signed, expiring pointer to a web conversation, carried in the wa.me pre-filled text. */
export function signResume(conversationId: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + TTL_SECONDS;
  return `${conversationId}.${exp}.${hmac(`resume.${conversationId}.${exp}`).slice(0, 22)}`;
}

export function verifyResume(text: string, now = Date.now()) {
  const m = text.match(RESUME_PATTERN);
  if (!m) return null;
  const [, id, exp, sig] = m;
  if (!safeEqual(hmac(`resume.${id}.${exp}`).slice(0, 22), sig)) return null;
  return Number(exp) * 1000 < now
    ? ({ expired: true } as const)
    : { conversationId: id.toLowerCase() };
}

export const resumeLink = (waNumber: string, token: string, lead: string) =>
  `https://wa.me/${waNumber}?text=${encodeURIComponent(`${lead} ${token}`)}`;
