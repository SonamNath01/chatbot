import "server-only";
import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { headers } from "next/headers";
import { connection } from "next/server";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { normalisePhone } from "@/lib/booking/checkout";
import { getSessionId, HttpError } from "@/lib/http";

const VERIFIED_DAYS = 30;

/**
 * The mobile number this browser proved with the booking OTP (`/api/booking-otp/*`), or a
 * Better Auth phone sign-in with a verified number. My Max has no other identity.
 */
export async function phoneForSession(sessionId: string) {
  const [row] = await db
    .select({ phone: schema.bookingOtps.phone })
    .from(schema.bookingOtps)
    .where(
      and(
        eq(schema.bookingOtps.sessionId, sessionId),
        isNotNull(schema.bookingOtps.verifiedAt),
        gt(schema.bookingOtps.verifiedAt, new Date(Date.now() - VERIFIED_DAYS * 86400_000)),
      ),
    )
    .orderBy(desc(schema.bookingOtps.verifiedAt))
    .limit(1);
  return row?.phone ?? null;
}

export async function currentPhone() {
  try {
    await connection();
  } catch (e) {
    if (!/outside a request scope/.test((e as Error).message)) throw e;
  }
  const sid = await getSessionId().catch(() => null);
  const fromOtp = sid ? await phoneForSession(sid) : null;
  if (fromOtp) return fromOtp;
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  return session?.user.phoneNumberVerified
    ? normalisePhone(session.user.phoneNumber as string | undefined)
    : null;
}

export async function requirePhone() {
  const phone = await currentPhone();
  if (!phone) throw new HttpError(401, "SIGN_IN", "Sign in with your mobile number first.");
  return phone;
}

/** Forgets every verification this browser made. */
export async function signOut(sessionId: string) {
  await db.delete(schema.bookingOtps).where(eq(schema.bookingOtps.sessionId, sessionId));
}
