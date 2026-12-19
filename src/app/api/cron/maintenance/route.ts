import { expireStaleBookings } from "@/lib/booking/fulfil";
import { releaseExpiredHolds } from "@/lib/booking/holds";
import { pruneRateLimits } from "@/lib/http";

/** Scheduled job: release expired holds, expire stale pending bookings, prune rate-limit windows. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  const [holds, bookings] = await Promise.all([releaseExpiredHolds(), expireStaleBookings()]);
  await pruneRateLimits();
  return Response.json({ releasedHolds: holds, expiredBookings: bookings, at: new Date().toISOString() });
}
