import type { Metadata } from "next";
import { Suspense } from "react";
import { RangeFilters } from "@/components/admin/dashboard-controls";
import { Denied, EmptyState, PageHeader, Panel, Skeleton, Table } from "@/components/admin/ui";
import { duration, pct } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { parseRange } from "@/lib/admin/filters";
import { getAgentStats } from "@/lib/admin/live";
import { istDateKey } from "@/lib/time";

export const metadata: Metadata = { title: "Agent performance" };

export default function AgentsPage(props: PageProps<"/admin/agents">) {
  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Agent performance"
        description="Chats each person handled, how fast they picked up and replied, and how customers rated them."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/agents">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("ops.read");
  if (!allowed) return <Denied what="agent performance" />;
  const r = parseRange(await searchParams, staff);
  const rows = await getAgentStats(r.from, r.to);
  return (
    <div className="mt-8 flex flex-col gap-6">
      <RangeFilters
        from={r.fromKey}
        to={r.toKey}
        today={istDateKey()}
        cinemaId={null}
        cinemas={[]}
        pinned
      />
      <Panel title="Agents" meta={`${r.fromKey} to ${r.toKey}`}>
        {rows.length === 0 ? (
          <EmptyState
            art="inbox"
            title="No hand-offs handled in this range."
            body="Pick a wider range, or wait for the first chat."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Agent</th>
                <th className="text-right!">Chats</th>
                <th className="text-right!">Waited before pick-up</th>
                <th className="text-right!">First reply</th>
                <th className="text-right!">Replies</th>
                <th className="text-right!">Rating</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.staffId}>
                  <td className="font-medium">{a.name}</td>
                  <td className="text-right font-mono tabular-nums">{a.chats}</td>
                  <td className="text-right font-mono tabular-nums">
                    {duration(a.medianWaitSeconds)}
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {duration(a.medianFirstReplySeconds)}
                  </td>
                  <td className="text-right font-mono tabular-nums">{a.replies}</td>
                  <td className="text-ink-2 text-right">
                    {a.rating == null ? "No ratings yet" : `${pct(a.rating, 0)} positive`}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="text-ink-3 mt-4 text-[12.5px]">
          Times are medians. Ratings are the thumbs up or down customers give a reply.
        </p>
      </Panel>
    </div>
  );
}
