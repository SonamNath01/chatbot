import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Badge,
  Denied,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  Table,
} from "@/components/admin/ui";
import { RightsRequestRow } from "@/components/care/admin-privacy";
import { RIGHT_LABEL } from "@/components/care/admin-labels";
import { when } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { consentLog, deskRightsRequests } from "@/lib/care/privacy";
import careEn from "@/messages/care/en";

export const metadata: Metadata = { title: "Privacy desk" };

export default function PrivacyDeskPage() {
  return (
    <>
      <PageHeader
        eyebrow="Care"
        title="Privacy desk"
        description="Requests under the Digital Personal Data Protection Act, 2023 must be answered within 90 days. Closing a request tells the customer on WhatsApp. The consent log is append-only."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[560px]" />}>
        <Desk />
      </Suspense>
    </>
  );
}

async function Desk() {
  const { allowed } = await pageStaffWith("audit.read");
  if (!allowed) return <Denied what="the privacy desk" />;
  const [requests, log] = await Promise.all([deskRightsRequests(), consentLog()]);
  return (
    <div className="mt-8 flex flex-col gap-6">
      <Panel
        title="Rights requests"
        meta={`${requests.filter((r) => r.status === "open" || r.status === "in_progress").length} open`}
        bodyClassName="p-0"
      >
        {requests.length === 0 ? (
          <EmptyState
            art="inbox"
            title="No requests."
            body="Requests made in the privacy centre land here with a 90-day deadline."
          />
        ) : (
          <ul>
            {requests.map((r) => (
              <RightsRequestRow
                key={r.id}
                request={{
                  id: r.id,
                  ref: r.ref,
                  kind: RIGHT_LABEL[r.kind] ?? r.kind,
                  details: r.details,
                  phone: r.phone ?? "—",
                  status: r.status,
                  response: r.response ?? "",
                  created: when(r.createdAt),
                  due: when(r.dueAt),
                  late: r.late,
                  handledBy: r.handledBy,
                }}
              />
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Consent log" meta={`Latest ${log.length}`} bodyClassName="p-0">
        {log.length === 0 ? (
          <EmptyState art="stub" title="No consent recorded yet." />
        ) : (
          <Table className="mx-0">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Purpose</th>
                <th>Choice</th>
                <th>Where</th>
                <th>Notice</th>
              </tr>
            </thead>
            <tbody>
              {log.map((l) => (
                <tr key={l.id}>
                  <td className="text-ink-3 font-mono text-[12.5px] tabular-nums">{when(l.at)}</td>
                  <td className="font-mono text-[13px]">
                    {l.who ?? "—"}
                    {l.minor && (
                      <span className="text-ink-3 block text-[12px]">
                        Under 18 · guardian {l.guardian ?? "—"}
                      </span>
                    )}
                  </td>
                  <td>
                    {careEn.purposes[l.purpose as keyof typeof careEn.purposes]?.title ?? l.purpose}
                  </td>
                  <td>
                    <Badge tone={l.granted ? "go" : "neutral"}>
                      {l.granted ? "Allowed" : "Withdrawn"}
                    </Badge>
                  </td>
                  <td className="text-ink-2 capitalize">{l.source}</td>
                  <td className="text-ink-3 font-mono text-[12.5px]">{l.noticeVersion}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
