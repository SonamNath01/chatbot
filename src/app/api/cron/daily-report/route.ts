import { safeEqual } from "@/lib/booking/tickets";
import { sendDailyReport } from "@/lib/admin/ops";

/** Daily at 08:30 IST: yesterday's summary to every manager who gets the report. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authorised = secret
    ? safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)
    : process.env.NODE_ENV !== "production";
  if (!authorised) return new Response("unauthorized", { status: 401 });
  const row = await sendDailyReport();
  return Response.json({ id: row.id, delivered: row.delivered.length });
}
