"use server";
import { runAction } from "@/lib/admin/guard";
import { scoreDay } from "@/lib/ai/quality";
import { audit } from "@/lib/staff";
import { addDaysKey, istDateKey } from "@/lib/time";

export async function scoreYesterday() {
  return runAction("analytics.read", async (actor) => {
    const day = addDaysKey(istDateKey(), -1);
    const n = await scoreDay(day);
    await audit(actor, "quality.score", "quality_score", null, null, { day, scored: n });
    return n;
  });
}
