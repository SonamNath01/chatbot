import type { Metadata } from "next";
import Form from "next/form";
import { Suspense } from "react";
import {
  Denied,
  Input,
  PageHeader,
  Panel,
  Skeleton,
  Stat,
  Table,
  btnClass,
} from "@/components/admin/ui";
import { CATEGORY_LABEL } from "@/components/care/admin-labels";
import { pageStaffWith } from "@/lib/admin/guard";
import { deskRows, monthReport } from "@/lib/care/complaints";
import { monthBounds } from "@/lib/care/rules";

export const metadata: Metadata = { title: "Grievance report" };

const hrs = (h: number | null) =>
  h == null ? "—" : h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`;

export default function ReportPage(props: PageProps<"/admin/complaints/report">) {
  return (
    <>
      <PageHeader
        eyebrow="Care"
        title="Grievance report"
        description="One month of complaints: how fast we replied, how fast we fixed them, and where they came from. The CSV has one line per complaint and no personal details."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Report searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Report({
  searchParams,
}: {
  searchParams: PageProps<"/admin/complaints/report">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="grievance reports" />;
  const m = (await searchParams).month;
  const { key, from, to } = monthBounds(typeof m === "string" ? m : "");
  const r = monthReport(await deskRows(staff, from, to));
  return (
    <div className="mt-8 flex flex-col gap-6">
      <Form action="/admin/complaints/report" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Month</span>
          <Input type="month" name="month" defaultValue={key} className="font-mono" />
        </label>
        <button type="submit" className={btnClass("primary")}>
          Show
        </button>
        <a href={`/api/complaints/report?month=${key}`} className={btnClass("outline")} download>
          Download CSV
        </a>
      </Form>
      <div className="border-rule grid grid-cols-2 gap-6 border p-4 md:grid-cols-4">
        <Stat label="Raised" value={r.total} foot={`${r.open} still open`} />
        <Stat
          label="Resolved"
          value={r.resolved}
          foot={r.onTimePct == null ? "" : `${r.onTimePct}% on time`}
        />
        <Stat
          label="Median first reply"
          value={hrs(r.medianAckHours)}
          foot={`${r.ackBreaches} past 48 h`}
        />
        <Stat
          label="Median fix"
          value={hrs(r.medianResolveHours)}
          foot={`${r.reopened} reopened`}
        />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {(["byCategory", "byCinema"] as const).map((k) => (
          <Panel
            key={k}
            title={k === "byCategory" ? "By category" : "By cinema"}
            bodyClassName="p-0"
          >
            {r[k].length === 0 ? (
              <p className="text-ink-3 p-4 text-[14px]">No complaints this month.</p>
            ) : (
              <Table className="mx-0 [&_table]:min-w-0">
                <thead>
                  <tr>
                    <th>{k === "byCategory" ? "Category" : "Cinema"}</th>
                    <th className="text-right">Raised</th>
                    <th className="text-right">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {r[k].map((g) => (
                    <tr key={g.name}>
                      <td>
                        {k === "byCategory"
                          ? (CATEGORY_LABEL[g.name as keyof typeof CATEGORY_LABEL] ?? g.name)
                          : g.name}
                      </td>
                      <td className="text-right font-mono tabular-nums">{g.total}</td>
                      <td className="text-right font-mono tabular-nums">{g.open}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        ))}
      </div>
    </div>
  );
}
