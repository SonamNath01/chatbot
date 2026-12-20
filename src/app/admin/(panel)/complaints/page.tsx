import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import {
  Badge,
  BtnLink,
  Denied,
  EmptyState,
  PageHeader,
  Panel,
  Select,
  Skeleton,
  Stat,
  Table,
  btnClass,
  cx,
} from "@/components/admin/ui";
import {
  CATEGORY_LABEL,
  CHANNEL_LABEL,
  LEVEL_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  TIMELINESS,
} from "@/components/care/admin-labels";
import { when } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { deskRows, summarise } from "@/lib/care/complaints";
import { CATEGORIES } from "@/lib/care/rules";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Complaints" };

const RANGES = { "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" } as const;
const VIEWS = { open: "Open", overdue: "Past target", all: "Everything" } as const;
const daysAgo = (days: number) => new Date(Date.now() - days * 86400_000);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function ComplaintsPage(props: PageProps<"/admin/complaints">) {
  return (
    <>
      <PageHeader
        eyebrow="Care"
        title="Complaints"
        description="Reply within 48 hours by law and within the hour by habit. Resolve payment problems in 24 hours, everything else in 48, and nothing later than a month."
        actions={
          <>
            <BtnLink href="/admin/complaints/report" size="sm">
              Monthly report
            </BtnLink>
            <BtnLink href="/admin/complaints/officer" size="sm" variant="ghost">
              Grievance officer
            </BtnLink>
          </>
        }
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[480px]" />}>
        <Desk searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Desk({
  searchParams,
}: {
  searchParams: PageProps<"/admin/complaints">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("inbox");
  if (!allowed) return <Denied what="complaints" />;
  const sp = await searchParams;
  const range = (one(sp.range) ?? "30") as keyof typeof RANGES;
  const days = Number(RANGES[range] ? range : "30");
  const view = (
    VIEWS[one(sp.view) as keyof typeof VIEWS] ? one(sp.view) : "open"
  ) as keyof typeof VIEWS;
  const category = CATEGORIES.find((c) => c === one(sp.category));
  const cinema = one(sp.cinema);

  const all = await deskRows(staff, daysAgo(days));
  const s = summarise(all);
  const rows = all
    .filter((r) => !category || r.category === category)
    .filter((r) => !cinema || r.cinema === cinema)
    .filter((r) =>
      view === "all"
        ? true
        : ["open", "acknowledged", "reopened"].includes(r.status) &&
          (view === "open" || r.timeliness !== "on_track"),
    )
    .sort((a, b) => b.level - a.level || +a.resolveTargetAt - +b.resolveTargetAt);
  const filtered = !!(category || cinema || view !== "open");

  return (
    <div className="mt-8 flex flex-col gap-6">
      <div className="border-rule grid grid-cols-2 gap-6 border p-4 md:grid-cols-5">
        <Stat label="Open" value={s.open} foot={`of ${s.total} raised`} />
        <Stat label="Past target" value={s.overdue} foot="1h reply, 24–48h fix" />
        <Stat label="Past legal limit" value={s.breached} foot="48h reply, 1 month fix" />
        <Stat label="Resolved" value={s.resolved} />
        <Stat
          label="On time"
          value={s.onTimePct == null ? "—" : `${s.onTimePct}%`}
          foot="of resolved"
        />
      </div>

      <Form
        action="/admin/complaints"
        className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(4,minmax(0,1fr))_auto] md:items-end"
        role="search"
      >
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Show</span>
          <Select name="view" defaultValue={view}>
            {Object.entries(VIEWS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Raised</span>
          <Select name="range" defaultValue={String(days)}>
            {Object.entries(RANGES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Category</span>
          <Select name="category" defaultValue={category ?? ""}>
            <option value="">Any category</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Cinema</span>
          <Select name="cinema" defaultValue={cinema ?? ""}>
            <option value="">All cinemas</option>
            {s.byCinema
              .filter((c) => c.name !== "—")
              .map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
          </Select>
        </label>
        <div className="col-span-2 flex gap-2 md:col-span-1">
          <button type="submit" className={cx(btnClass("primary"), "flex-1 md:flex-none")}>
            Filter
          </button>
          {filtered && (
            <Link href="/admin/complaints" className={btnClass("ghost")}>
              Clear
            </Link>
          )}
        </div>
      </Form>

      <Panel
        title="Desk"
        meta={`${rows.length} ${rows.length === 1 ? "complaint" : "complaints"}`}
        bodyClassName="p-0"
      >
        {rows.length === 0 ? (
          <EmptyState
            art="inbox"
            title={filtered ? "Nothing matches." : "All caught up."}
            body={
              filtered
                ? "Widen the dates or clear the filters."
                : "New complaints from the site, chat and WhatsApp land here straight away."
            }
          />
        ) : (
          <Table className="mx-0">
            <thead>
              <tr>
                <th>Reference</th>
                <th>About</th>
                <th>Cinema</th>
                <th>Status</th>
                <th>Timing</th>
                <th>With</th>
                <th>Raised</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link
                      href={`/admin/complaints/${r.id}`}
                      className="font-mono font-medium tracking-[0.04em] whitespace-nowrap underline-offset-4 hover:underline"
                    >
                      {r.ref}
                    </Link>
                    <span className="text-ink-3 block text-[12px]">
                      {CHANNEL_LABEL[r.channel] ?? r.channel}
                    </span>
                  </td>
                  <td>{CATEGORY_LABEL[r.category as keyof typeof CATEGORY_LABEL] ?? r.category}</td>
                  <td className="text-ink-2">{r.cinema ?? "—"}</td>
                  <td>
                    <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status] ?? r.status}</Badge>
                  </td>
                  <td>
                    <Badge tone={TIMELINESS[r.timeliness].tone}>
                      {TIMELINESS[r.timeliness].label}
                    </Badge>
                  </td>
                  <td className="text-ink-2">{LEVEL_LABEL[r.level]}</td>
                  <td className="text-ink-3 font-mono text-[12.5px] tabular-nums">
                    {when(r.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        {(["byCategory", "byCinema"] as const).map((k) => (
          <Panel
            key={k}
            title={k === "byCategory" ? "By category" : "By cinema"}
            bodyClassName="p-0"
          >
            {s[k].length === 0 ? (
              <p className="text-ink-3 p-4 text-[14px]">No complaints in this range.</p>
            ) : (
              <Table className="mx-0 [&_table]:min-w-0">
                <thead>
                  <tr>
                    <th>{k === "byCategory" ? "Category" : "Cinema"}</th>
                    <th className="text-right">Raised</th>
                    <th className="text-right">Open</th>
                    <th className="text-right">Late</th>
                  </tr>
                </thead>
                <tbody>
                  {s[k].map((g) => (
                    <tr key={g.name}>
                      <td>
                        {k === "byCategory"
                          ? (CATEGORY_LABEL[g.name as keyof typeof CATEGORY_LABEL] ?? g.name)
                          : g.name}
                      </td>
                      <td className="text-right font-mono tabular-nums">{g.total}</td>
                      <td className="text-right font-mono tabular-nums">{g.open}</td>
                      <td
                        className={cx(
                          "text-right font-mono tabular-nums",
                          g.overdue && "text-exit-ink",
                        )}
                      >
                        {g.overdue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        ))}
      </div>
      {can(staff.role, "analytics.read") && (
        <a
          href={`/api/complaints/report`}
          className={cx(btnClass("ghost", "sm"), "self-start")}
          download
        >
          Download this month as CSV
        </a>
      )}
    </div>
  );
}
