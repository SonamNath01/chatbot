import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { SendReportButton } from "@/components/admin/report-preview";
import { Badge, Denied, PageHeader, Panel, Skeleton } from "@/components/admin/ui";
import { whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { buildDailyReport } from "@/lib/admin/ops";
import { addDaysKey, istDateKey } from "@/lib/time";

export const metadata: Metadata = { title: "Daily report" };

export default function DailyReportPage(props: PageProps<"/admin/daily-report">) {
  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Daily report"
        description="The short WhatsApp summary managers get at 8:30 every morning, built from the dashboard numbers."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Content {...props} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: PageProps<"/admin/daily-report">) {
  const { allowed } = await pageStaffWith("ops.read");
  if (!allowed) return <Denied what="the daily report" />;
  const yesterday = addDaysKey(istDateKey(), -1);
  const raw = (await searchParams).day;
  const day =
    typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= yesterday
      ? raw
      : yesterday;
  const [report, sent] = await Promise.all([
    buildDailyReport(day),
    db
      .select()
      .from(schema.opsAlerts)
      .where(eq(schema.opsAlerts.kind, "daily_report"))
      .orderBy(desc(schema.opsAlerts.createdAt))
      .limit(10),
  ]);
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <Panel title="Preview" meta={day}>
        <form className="mb-5 flex items-end gap-2" method="get">
          <label className="flex flex-col gap-1.5">
            <span className="micro text-ink-2">Day</span>
            <input
              type="date"
              name="day"
              defaultValue={day}
              max={yesterday}
              className="bg-paper-2 h-10 rounded-xs px-3 font-mono text-[14px] [color-scheme:dark]"
            />
          </label>
          <button
            type="submit"
            className="bg-paper-3 hover:bg-ink hover:text-paper h-10 rounded-xs px-4 text-[14px] transition-colors"
          >
            Show
          </button>
        </form>
        <div className="rounded-[18px] bg-[#0b141a] p-4">
          <div className="max-w-[340px] rounded-[12px] rounded-tl-none bg-[#202c33] px-3 py-2 text-[14.5px] leading-[1.45] whitespace-pre-line text-[#e9edef]">
            {report.text}
            <span className="mt-1 block text-right text-[11px] text-[#8696a0]">08:30</span>
          </div>
        </div>
        <SendReportButton day={day} />
      </Panel>
      <Panel title="Sent" meta="Last 10">
        {sent.length === 0 ? (
          <p className="text-ink-2 text-[14px]">
            Nothing sent yet. The first report goes out tomorrow at 8:30.
          </p>
        ) : (
          <ul className="divide-rule flex flex-col divide-y">
            {sent.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0"
              >
                <span className="text-[14px]">{r.title}</span>
                <span className="flex items-center gap-2">
                  <Badge>{r.delivered.length} sent</Badge>
                  <span className="text-ink-3 font-mono text-[12px]">{whenShort(r.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
