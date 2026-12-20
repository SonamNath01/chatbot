import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { getSessionId } from "@/lib/http";
import { normalisePhone } from "./checkout";
import { verifyShareToken } from "./orders";
import { verifyBookingAccess, verifyBookingView } from "./tickets";

/**
 * A booking is visible to: the browser session that made it, a holder of a signed access token
 * (from the e-ticket link or a successful code+phone look-up), or the signed-in owner. Staff use the
 * admin panel, which checks role and cinema. `allowed` means full control; `view` also covers a
 * shared read-only ticket link.
 */
export async function canAccessBooking(bookingId: string, token?: string | null) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId))
    return { booking: null, allowed: false, view: false };
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!b) return { booking: null, allowed: false, view: false };
  if (verifyBookingAccess(token, bookingId)) return { booking: b, allowed: true, view: true };
  const sid = await getSessionId().catch(() => null);
  if (sid && b.sessionId === sid) return { booking: b, allowed: true, view: true };
  const h = await headers();
  const session = await auth.api.getSession({ headers: h }).catch(() => null);
  if (session) {
    if (b.userId === session.user.id) return { booking: b, allowed: true, view: true };
    const phone = normalisePhone(session.user.phoneNumber as string | undefined);
    if (phone && session.user.phoneNumberVerified && b.contactPhone === phone)
      return { booking: b, allowed: true, view: true };
  }
  return { booking: b, allowed: false, view: verifyBookingView(token, bookingId) };
}

/** Who may pay an order: anyone who can see its booking, or a friend holding a split-share link. */
export async function canPayOrder(orderId: string, token?: string | null) {
  const share = await db.query.bookingOrders.findFirst({
    where: eq(schema.bookingOrders.providerOrderId, orderId),
  });
  if (share?.kind === "share" && verifyShareToken(share.id, token))
    return { bookingId: share.bookingId, allowed: true };
  const bookingId =
    share?.bookingId ??
    (await db.query.payments.findFirst({ where: eq(schema.payments.providerOrderId, orderId) }))
      ?.bookingId;
  if (!bookingId) return { bookingId: null, allowed: false };
  const { allowed } = await canAccessBooking(bookingId, token);
  return { bookingId, allowed };
}
