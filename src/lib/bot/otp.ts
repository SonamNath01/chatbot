import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalisePhone } from "@/lib/booking/checkout";
import {
  isPhoneVerified,
  otpDeliverable,
  sendBookingOtp,
  verifyBookingOtp,
} from "@/lib/booking/otp";
import { getBookingSettings } from "@/lib/booking/settings";
import { rateLimit } from "@/lib/http";
import { fmt } from "@/lib/i18n";
import { otpMessages } from "@/messages/bot/otp";
import { say, type TurnState } from "./flow";

const maskPhone = (p: string) => `••••••${p.slice(-4)}`;

/** Same rule as web checkout: a booking needs a mobile verified by OTP in this browser session, a verified account number, or the WhatsApp number itself. */
async function mobileVerified(s: TurnState, phone: string) {
  const { tc } = s;
  const wa =
    tc.channel === "whatsapp" && tc.conv.externalId ? normalisePhone(tc.conv.externalId) : null;
  if (wa && wa === phone) return true;
  if (tc.conv.userId) {
    const u = await db.query.user.findFirst({ where: eq(schema.user.id, tc.conv.userId) });
    if (u?.phoneNumberVerified && normalisePhone(u.phoneNumber ?? undefined) === phone) return true;
  }
  return isPhoneVerified(phone, tc.sessionId);
}

export async function otpGateOn() {
  return (await getBookingSettings()).otpRequired && otpDeliverable();
}

/** Returns true when the turn must stop to verify the mobile first. */
export async function requireVerifiedMobile(s: TurnState, phone: string | null) {
  if (!(await otpGateOn())) return false;
  const t = otpMessages(s.tc.lang);
  const ctx = s.tc.ctx;
  if (!phone) {
    ctx.flow = "contact";
    say(s, t.needMobile);
    s.replies = [];
    return true;
  }
  if (await mobileVerified(s, phone)) return false;
  await sendOtp(s, phone);
  return true;
}

export async function sendOtp(s: TurnState, phone: string) {
  const t = otpMessages(s.tc.lang);
  const ctx = s.tc.ctx;
  ctx.flow = "otp";
  ctx.otpPhone = phone;
  s.replies = [
    { label: t.resend, value: "/otp resend" },
    { label: t.change, value: "/otp change" },
  ];
  try {
    await rateLimit("booking-otp-send", 3, 600, phone);
    await rateLimit("booking-otp-send-chat", 10, 3600, s.tc.sessionId);
  } catch {
    say(s, t.tooMany);
    return;
  }
  const r = await sendBookingOtp(phone, s.tc.sessionId).catch(() => null);
  if (!r) {
    say(s, t.unavailable);
    return;
  }
  say(s, fmt(t.sent, { phone: maskPhone(phone) }));
  if (r.via === "dev" && r.devCode) say(s, fmt(t.devCode, { code: r.devCode }));
  s.toolCalls.push({
    name: "send_otp",
    args: { phone: maskPhone(phone) },
    ok: true,
    ms: 0,
    by: "rules",
  });
}

/** Checks a typed code; on success the caller carries on to payment. */
export async function submitOtp(s: TurnState, code: string) {
  const t = otpMessages(s.tc.lang);
  const ctx = s.tc.ctx;
  const phone = ctx.otpPhone;
  if (!phone) return false;
  try {
    await rateLimit("booking-otp-verify", 10, 900, phone);
  } catch {
    say(s, t.tooMany);
    return false;
  }
  const r = await verifyBookingOtp(phone, s.tc.sessionId, code);
  s.toolCalls.push({
    name: "verify_otp",
    args: { phone: maskPhone(phone) },
    ok: r === "ok",
    ms: 0,
    by: "rules",
  });
  if (r === "ok") {
    delete ctx.otpPhone;
    delete ctx.flow;
    say(s, t.verified);
    return true;
  }
  say(s, r === "wrong" ? t.wrong : t.expired);
  s.replies = [
    { label: t.resend, value: "/otp resend" },
    { label: t.change, value: "/otp change" },
  ];
  return false;
}

export const isOtpCode = (text: string) => /^\s*\d{6}\s*$/.test(text);
