"use server";
import { runAction } from "@/lib/admin/guard";
import { draftFilmContent } from "@/lib/ai/drafts";
import { complaintReport, saveReport, suggestEmptyShowCoupons, weekKey } from "@/lib/ai/insights";
import { audit } from "@/lib/staff";

export async function findEmptyShows() {
  return runAction("offers.write", async (actor) => {
    const n = await suggestEmptyShowCoupons();
    await audit(actor, "coupon.suggest", "brain_draft", null, null, { drafted: n });
    return n;
  });
}

export async function draftContentNow() {
  return runAction("analytics.read", async (actor) => {
    const n = await draftFilmContent(10);
    await audit(actor, "content.draft", "brain_draft", null, null, { drafted: n });
    return n;
  });
}

export async function refreshComplaints() {
  return runAction("analytics.read", async (actor) => {
    const data = await complaintReport(7);
    await saveReport("complaints", weekKey(), { cinemas: data });
    await audit(actor, "report.complaints", "brain_report", null, null, { cinemas: data.length });
  });
}
