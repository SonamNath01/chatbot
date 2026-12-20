import { runAccountJobs } from "@/lib/account/jobs";
import { safeEqual } from "@/lib/booking/tickets";

export const maxDuration = 300;

/** Every 10 minutes: reminders, refund notices, waitlist, recovery, ratings, stars, win-back, diary, birthdays, passes. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authorised = secret
    ? safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)
    : process.env.NODE_ENV !== "production";
  if (!authorised) return new Response("unauthorized", { status: 401 });
  return Response.json({ ...(await runAccountJobs()), at: new Date().toISOString() });
}
