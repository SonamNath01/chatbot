import { expireStaleBookings } from "@/lib/booking/fulfil";
import { releaseExpiredHolds } from "@/lib/booking/holds";
import { bookingSweep } from "@/lib/booking/orders";
import { safeEqual } from "@/lib/booking/tickets";
import { pruneRateLimits } from "@/lib/http";

/** Scheduled job: release expired holds, expire stale pending bookings, prune rate-limit windows. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authorised = secret ? safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`) : process.env.NODE_ENV !== "production";
  if (!authorised) return new Response("unauthorized", { status: 401 });
  const [holds, bookings] = await Promise.all([releaseExpiredHolds(), expireStaleBookings()]);
  await pruneRateLimits();
  const sweep = await bookingSweep();
  return Response.json({ releasedHolds: holds, expiredBookings: bookings, ...sweep, at: new Date().toISOString() });
}
