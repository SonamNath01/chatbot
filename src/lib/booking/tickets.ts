import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function secret() {
  const s = process.env.TICKET_SIGNING_SECRET;
  if (!s || s.length < 16) throw new Error("TICKET_SIGNING_SECRET is missing or too short");
  return s;
}

/** Human booking code, e.g. "IV7K3QPA". Unambiguous characters only. */
export function newBookingCode() {
  let c = "IV";
  for (let i = 0; i < 6; i++) c += ALPHABET[randomInt(ALPHABET.length)];
  return c;
}

/** Stub serial, e.g. "IVL·AMD·2412·004217". */
export function newSerial(cinemaCode: string, startsAt: Date) {
  const mmdd = `${String(startsAt.getUTCMonth() + 1).padStart(2, "0")}${String(startsAt.getUTCDate()).padStart(2, "0")}`;
  return `IVL·${cinemaCode}·${mmdd}·${String(randomInt(1_000_000)).padStart(6, "0")}`;
}

export const hmac = (data: string) =>
  createHmac("sha256", secret()).update(data).digest("base64url");

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** QR payload: `IVL1.<bookingId>.<code>.<sig>`; verified at check-in. */
export function signTicket(bookingId: string, code: string) {
  const body = `IVL1.${bookingId}.${code}`;
  return `${body}.${hmac(body).slice(0, 22)}`;
}

export function verifyTicket(payload: string): { bookingId: string; code: string } | null {
  const parts = payload.trim().split(".");
  if (parts.length !== 4 || parts[0] !== "IVL1") return null;
  const body = parts.slice(0, 3).join(".");
  if (!safeEqual(hmac(body).slice(0, 22), parts[3])) return null;
  return { bookingId: parts[1], code: parts[2] };
}

export async function ticketQrDataUrl(bookingId: string, code: string) {
  return QRCode.toDataURL(signTicket(bookingId, code), {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 360,
    color: { dark: "#111110", light: "#FFFFFF" },
  });
}

export async function ticketQrSvg(bookingId: string, code: string) {
  return QRCode.toString(signTicket(bookingId, code), {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 0,
    color: { dark: "#111110", light: "#0000" },
  });
}

/** Short-lived signed token that lets a guest view/manage a booking without logging in. */
export function signBookingAccess(bookingId: string, ttlSeconds = 60 * 60 * 24 * 30) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = `${bookingId}.${exp}`;
  return `${body}.${hmac(`access.${body}`).slice(0, 22)}`;
}

export function verifyBookingAccess(token: string | null | undefined, bookingId: string) {
  if (!token) return false;
  const [id, exp, sig] = token.split(".");
  if (id !== bookingId || !exp || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  return safeEqual(hmac(`access.${id}.${exp}`).slice(0, 22), sig);
}

/** Read-only link for sharing a ticket with friends: shows the ticket and QR, but can't manage the booking. */
export function signBookingView(bookingId: string, ttlSeconds = 60 * 60 * 24 * 30) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = `${bookingId}.${exp}`;
  return `${body}.v${hmac(`view.${body}`).slice(0, 22)}`;
}

export function verifyBookingView(token: string | null | undefined, bookingId: string) {
  if (!token) return false;
  const [id, exp, sig] = token.split(".");
  if (id !== bookingId || !exp || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  return safeEqual(`v${hmac(`view.${id}.${exp}`).slice(0, 22)}`, sig);
}
