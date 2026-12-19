import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { getSessionId } from "@/lib/http";
import { getStaff } from "@/lib/staff";
import { normalisePhone } from "./checkout";
import { verifyBookingAccess } from "./tickets";

/**
 * A booking is visible to: the browser session that made it, a holder of a signed access token
 * (from the e-ticket link or a successful code+phone look-up), the signed-in owner, or staff.
 */
export async function canAccessBooking(bookingId: string, token?: string | null) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId))
    return { booking: null, allowed: false };
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!b) return { booking: null, allowed: false };
  if (verifyBookingAccess(token, bookingId)) return { booking: b, allowed: true };
  const sid = await getSessionId().catch(() => null);
  if (sid && b.sessionId === sid) return { booking: b, allowed: true };
  const h = await headers();
  const session = await auth.api.getSession({ headers: h }).catch(() => null);
  if (session) {
    if (b.userId === session.user.id) return { booking: b, allowed: true };
    const phone = normalisePhone(session.user.phoneNumber as string | undefined);
    if (phone && session.user.phoneNumberVerified && b.contactPhone === phone)
      return { booking: b, allowed: true };
  }
  if (await getStaff(h)) return { booking: b, allowed: true };
  return { booking: b, allowed: false };
}
