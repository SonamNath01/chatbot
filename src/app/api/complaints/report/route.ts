import { csvResponse, toCsv } from "@/lib/admin/csv";
import { adminRoute } from "@/lib/admin/guard";
import { deskRows, monthReport } from "@/lib/care/complaints";
import { monthBounds } from "@/lib/care/rules";
import { audit } from "@/lib/staff";

/** Monthly grievance report as CSV: one row per complaint, no personal details. */
export const GET = adminRoute("analytics.read", async (staff, req) => {
  const month = new URL(req.url).searchParams.get("month") ?? "";
  const { from, to, key } = monthBounds(month);
  const r = monthReport(await deskRows(staff, from, to));
  await audit(staff, "complaints.report_export", "complaints", key, null, { rows: r.csv.length });
  return csvResponse(`grievance-report-${key}.csv`, toCsv(r.csv));
});
