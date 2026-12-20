import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Denied, PageHeader, Panel, Skeleton, cx } from "@/components/admin/ui";
import { ComplaintActions } from "@/components/care/admin-complaint";
import {
  CATEGORY_LABEL,
  CHANNEL_LABEL,
  LEVEL_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  TEAM_LABEL,
  TIMELINESS,
} from "@/components/care/admin-labels";
import { db, schema } from "@/db";
import { LANG_LABEL, rupees, when } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { staffCanSee } from "@/lib/care/complaints";
import { openContact } from "@/lib/care/pii";
import { maskEmail, maskPhone, timeliness, type Category } from "@/lib/care/rules";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Complaint" };

const EVENT: Record<string, string> = {
  created: "Raised",
  notified: "Customer notified",
  routed: "Routed",
  acknowledged: "Acknowledged",
  reply: "Reply sent",
  note: "Internal note",
  resolution_proposed: "Resolution proposed",
  resolved: "Resolved",
  reopened: "Reopened by customer",
  feedback: "Customer confirmed it's resolved",
  escalated: "Escalated",
};

export default function ComplaintPage(props: PageProps<"/admin/complaints/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[640px]" />}>
      <Detail params={props.params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: PageProps<"/admin/complaints/[id]">["params"] }) {
  const { staff, allowed } = await pageStaffWith("inbox");
  if (!allowed) return <Denied what="complaints" />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const row = await db
    .select({ c: schema.complaints, cinema: schema.cinemas.name, booking: schema.bookings.code })
    .from(schema.complaints)
    .leftJoin(schema.cinemas, eq(schema.cinemas.id, schema.complaints.cinemaId))
    .leftJoin(schema.bookings, eq(schema.bookings.id, schema.complaints.bookingId))
    .where(eq(schema.complaints.id, id))
    .then((r) => r[0]);
  if (!row || !staffCanSee(staff, row.c)) notFound();
  const { c } = row;
  const events = await db
    .select()
    .from(schema.complaintEvents)
    .where(eq(schema.complaintEvents.complaintId, c.id))
    .orderBy(asc(schema.complaintEvents.createdAt));
  const contact = openContact(c);
  const t = timeliness({
    category: c.category as Category,
    createdAt: c.createdAt,
    acknowledgedAt: c.acknowledgedAt,
    resolvedAt: c.resolvedAt,
  });
  const facts: [string, React.ReactNode][] = [
    ["Channel", CHANNEL_LABEL[c.channel] ?? c.channel],
    ["Team", TEAM_LABEL[c.team] ?? c.team],
    ["With", LEVEL_LABEL[c.level]],
    ["Cinema", row.cinema ?? "—"],
    [
      "Booking",
      row.booking ? (
        <Link
          href={`/admin/bookings/${c.bookingId}`}
          className="font-mono underline-offset-4 hover:underline"
        >
          {row.booking}
        </Link>
      ) : (
        "—"
      ),
    ],
    ["Customer", c.anonymous ? "Anonymous" : (c.name ?? "—")],
    ["Mobile", maskPhone(contact.phone) ?? "—"],
    ["Email", maskEmail(contact.email) ?? "—"],
    ["Language", LANG_LABEL[c.language] ?? c.language],
    ["Raised", when(c.createdAt)],
    ["Reply by", `${when(c.ackTargetAt)} (law: ${when(c.ackDueAt)})`],
    ["Resolve by", `${when(c.resolveTargetAt)} (law: ${when(c.resolveDueAt)})`],
  ];

  return (
    <>
      <PageHeader
        eyebrow="Care · Complaint"
        title={<span className="font-mono tracking-[0.02em]">{c.ref}</span>}
        description={CATEGORY_LABEL[c.category as Category] ?? c.category}
        actions={
          <span className="flex flex-wrap gap-2">
            <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
            <Badge tone={TIMELINESS[t].tone}>{TIMELINESS[t].label}</Badge>
            {c.reopenCount > 0 && <Badge tone="exit">Reopened ×{c.reopenCount}</Badge>}
          </span>
        }
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          <Panel title="What they said">
            {c.translation ? (
              <div className="grid gap-4 md:grid-cols-2">
                <figure>
                  <figcaption className="micro text-ink-3 mb-1.5">
                    Original ({LANG_LABEL[c.language] ?? c.language})
                  </figcaption>
                  <p lang={c.language} className="text-[15px] whitespace-pre-wrap">
                    {c.description}
                  </p>
                </figure>
                <figure>
                  <figcaption className="micro text-ink-3 mb-1.5">
                    English (machine translation)
                  </figcaption>
                  <p className="text-[15px] whitespace-pre-wrap">{c.translation}</p>
                </figure>
              </div>
            ) : (
              <p className="text-[15px] whitespace-pre-wrap">{c.description}</p>
            )}
            {c.evidence.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-3">
                {c.evidence.map((e) => {
                  const src = `/api/complaints/${c.ref}/evidence/${e.key.split("/").pop()}`;
                  return (
                    <li key={e.key}>
                      <a
                        href={src}
                        target="_blank"
                        rel="noreferrer"
                        className="border-rule hover:border-ink block border transition-colors"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- private, staff-only bytes */}
                        <img src={src} alt="Customer photo" className="h-28 w-28 object-cover" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Timeline" bodyClassName="p-0">
            <ol>
              {events.map((e) => (
                <li
                  key={e.id}
                  className={cx(
                    "border-rule border-t px-4 py-3 first:border-t-0",
                    e.kind === "note" && "bg-paper-2",
                  )}
                >
                  <p className="flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
                    <span className="font-medium">
                      {EVENT[e.kind] ?? e.kind}
                      {e.actor && <span className="text-ink-3 font-normal"> · {e.actor}</span>}
                    </span>
                    <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                      {when(e.createdAt)}
                    </span>
                  </p>
                  {e.body && (
                    <p className="text-ink-2 mt-1 text-[14px] whitespace-pre-wrap">{e.body}</p>
                  )}
                  {e.original && (
                    <p className="text-ink-3 mt-1 text-[13px] whitespace-pre-wrap">
                      Written as: {e.original}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Details" bodyClassName="p-0">
            <dl>
              {facts.map(([k, v]) => (
                <div
                  key={k}
                  className="border-rule grid grid-cols-[96px_1fr] gap-3 border-t px-4 py-2.5 text-[14px] first:border-t-0"
                >
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          {c.resolution && (
            <Panel
              title="Resolution"
              meta={c.resolution.approvedAt ? "Approved" : "Waiting for approval"}
            >
              <p className="text-[15px] font-medium capitalize">
                {c.resolution.kind}
                {c.resolution.amountPaise ? ` · ${rupees(c.resolution.amountPaise)}` : ""}
                {c.resolution.couponCode ? ` · ${c.resolution.couponCode}` : ""}
              </p>
              {c.resolution.note && (
                <p className="text-ink-2 mt-1 text-[14px]">{c.resolution.note}</p>
              )}
              <p className="text-ink-3 mt-2 text-[12.5px]">
                Proposed by {c.resolution.proposedBy}
                {c.resolution.approvedBy ? `, approved by ${c.resolution.approvedBy}` : ""}
              </p>
            </Panel>
          )}
          <ComplaintActions
            id={c.id}
            acknowledged={!!c.acknowledgedAt}
            resolved={c.status === "resolved" || c.status === "closed"}
            hasBooking={!!c.bookingId}
            proposal={c.resolution && !c.resolution.approvedAt ? c.resolution.kind : null}
            canApprove={can(staff.role, "bookings.refund_override")}
            customerLanguage={LANG_LABEL[c.language] ?? c.language}
            anonymous={c.anonymous && !contact.phone && !contact.email}
          />
        </div>
      </div>
    </>
  );
}
