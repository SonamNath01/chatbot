import { safeEqual } from "@/lib/booking/tickets";
import { runEscalation } from "@/lib/care/complaints";

/** Scheduled job: escalates complaints as their deadlines near (Vercel cron, `CRON_SECRET`). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authorised = secret
    ? safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)
    : process.env.NODE_ENV !== "production";
  if (!authorised) return new Response("unauthorized", { status: 401 });
  return Response.json({ ...(await runEscalation()), at: new Date().toISOString() });
}
