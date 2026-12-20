import { draftFilmContent, draftTranslations, learnFaqs } from "@/lib/ai/drafts";
import {
  complaintReport,
  demandForecast,
  saveReport,
  suggestEmptyShowCoupons,
  weekKey,
} from "@/lib/ai/insights";
import { scoreDay } from "@/lib/ai/quality";
import { safeEqual } from "@/lib/booking/tickets";
import { errorMessage } from "@/lib/http";
import { addDaysKey, istDateKey, istDayOfWeek } from "@/lib/time";

/**
 * Daily at 09:00 IST: score yesterday's chats, learn FAQs, draft translations, film copy and
 * empty-show coupons, and refresh the demand forecast. Mondays add the weekly complaint report.
 * Every step has a rules path, so the job also runs with the AI off.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authorised = secret
    ? safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)
    : process.env.NODE_ENV !== "production";
  if (!authorised) return new Response("unauthorized", { status: 401 });
  const today = istDateKey();
  const out: Record<string, number | string> = {};
  const step = async (name: string, fn: () => Promise<number>) => {
    try {
      out[name] = await fn();
    } catch (e) {
      console.error(`[cron:brain] ${name}`, errorMessage(e));
      out[name] = "failed";
    }
  };
  await step("quality", () => scoreDay(addDaysKey(today, -1)));
  await step("faqDrafts", () => learnFaqs());
  await step("translations", () => draftTranslations());
  await step("content", () => draftFilmContent());
  await step("coupons", () => suggestEmptyShowCoupons());
  await step("demand", async () => {
    const d = await demandForecast();
    await saveReport("demand", today, d);
    return d.groups.length;
  });
  if (istDayOfWeek(new Date()) === 1 || req.headers.get("x-force-weekly") === "1")
    await step("complaints", async () => {
      const r = await complaintReport();
      await saveReport("complaints", weekKey(), { cinemas: r });
      return r.length;
    });
  return Response.json({ ...out, at: new Date().toISOString() });
}
