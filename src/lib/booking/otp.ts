import "server-only";
import { randomInt } from "node:crypto";
import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { demoMode } from "@/lib/demo";
import { waConfigured } from "@/lib/whatsapp/client";
import { sendOtpOnWhatsApp } from "@/lib/whatsapp/otp";
import { BookingError } from "./errors";
import { hmac, safeEqual } from "./tickets";

const TTL_MIN = 5;
const MAX_ATTEMPTS = 5;
const VERIFIED_DAYS = 30;

const hashCode = (phone: string, code: string) => hmac(`booking-otp.${phone}.${code}`);
const mask = (phone: string) => `${phone.slice(0, 5)}•••••${phone.slice(-2)}`;

/** WhatsApp when configured; otherwise the code is echoed to the page in development and in demo mode. */
export const otpDeliverable = () =>
  waConfigured() ||
  demoMode() ||
  (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test");

export async function sendBookingOtp(phone: string, sessionId: string) {
  const code = String(randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + TTL_MIN * 60_000);
  await db
    .insert(schema.bookingOtps)
    .values({ phone, sessionId, codeHash: hashCode(phone, code), expiresAt });
  const sent = await sendOtpOnWhatsApp(phone, code).catch(() => false);
  if (sent) return { via: "whatsapp" as const, expiresAt: expiresAt.toISOString() };
  if (demoMode()) return { via: "dev" as const, devCode: code, expiresAt: expiresAt.toISOString() };
  if (process.env.NODE_ENV === "production")
    throw new BookingError(
      "PAYMENT_INVALID",
      "We can't send a code right now. Try again in a minute.",
    );
  console.info(`[dev otp] booking ${mask(phone)} → ${code}`);
  return { via: "dev" as const, devCode: code, expiresAt: expiresAt.toISOString() };
}

export async function verifyBookingOtp(phone: string, sessionId: string, code: string) {
  const [row] = await db
    .select()
    .from(schema.bookingOtps)
    .where(
      and(
        eq(schema.bookingOtps.phone, phone),
        eq(schema.bookingOtps.sessionId, sessionId),
        gt(schema.bookingOtps.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(schema.bookingOtps.createdAt))
    .limit(1);
  if (!row || row.attempts >= MAX_ATTEMPTS) return "expired" as const;
  if (row.verifiedAt) return "ok" as const;
  if (!safeEqual(row.codeHash, hashCode(phone, code))) {
    await db
      .update(schema.bookingOtps)
      .set({ attempts: row.attempts + 1 })
      .where(eq(schema.bookingOtps.id, row.id));
    return row.attempts + 1 >= MAX_ATTEMPTS ? ("expired" as const) : ("wrong" as const);
  }
  await db
    .update(schema.bookingOtps)
    .set({ verifiedAt: new Date() })
    .where(eq(schema.bookingOtps.id, row.id));
  return "ok" as const;
}

export async function isPhoneVerified(phone: string, sessionId: string) {
  const row = await db.query.bookingOtps.findFirst({
    where: and(
      eq(schema.bookingOtps.phone, phone),
      eq(schema.bookingOtps.sessionId, sessionId),
      isNotNull(schema.bookingOtps.verifiedAt),
      gt(schema.bookingOtps.verifiedAt, new Date(Date.now() - VERIFIED_DAYS * 86400_000)),
    ),
  });
  return !!row;
}
