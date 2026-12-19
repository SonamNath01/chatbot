import { safeEqual } from "@/lib/booking/tickets";
import { markConversions } from "@/lib/admin/experiments";
import { runMonitor } from "@/lib/admin/ops";

/** Every 5 minutes (GitHub Actions schedule): anomaly alerts and A/B conversions. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authorised = secret
    ? safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)
    : process.env.NODE_ENV !== "production";
  if (!authorised) return new Response("unauthorized", { status: 401 });
  const [monitor, conversions] = await Promise.all([runMonitor(), markConversions()]);
  return Response.json({ ...monitor, conversions, at: new Date().toISOString() });
}
