import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import {
  Badge,
  Denied,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  Table,
} from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { demandForecast } from "@/lib/ai/insights";
import { fmtIST } from "@/lib/time";
import { can } from "@/lib/staff";
import { ActBtn } from "../languages/ui";
import { approveContent, approveCoupon, rejectDraft } from "../faq-learning/actions";
import { draftContentNow, findEmptyShows, refreshComplaints } from "./actions";

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Insights"
        description="Expected demand for the next week, coupon ideas for shows that look empty, what customers complained about and draft film copy. Built from booking history with plain statistics."
      />
      <div className="mt-8 flex flex-col gap-10">
        <Suspense fallback={<Skeleton className="h-[360px]" />}>
          <Demand />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-[240px]" />}>
          <Coupons />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-[240px]" />}>
          <Complaints />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-[240px]" />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

const BASIS: Record<string, string> = {
  film: "this film's recent shows",
  slot: "this time slot",
  city: "the city average",
  default: "no history yet",
};

async function Demand() {
  const { allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="insights" />;
  const f = await demandForecast(7);
  return (
    <Panel title="Demand, next 7 days" meta="Weighted recent occupancy by film, slot and city">
      {f.groups.length ? (
        <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
          <Table>
            <thead>
              <tr>
                <th>Film</th>
                <th>City</th>
                <th className="text-right">Shows</th>
                <th className="text-right">Expected seats</th>
                <th className="text-right">Busy shows</th>
              </tr>
            </thead>
            <tbody>
              {f.groups.slice(0, 20).map((g) => (
                <tr key={`${g.city}${g.film}${g.language}`}>
                  <td>
                    {g.film} <span className="text-ink-3">{g.language}</span>
                  </td>
                  <td>{g.city}</td>
                  <td className="text-right tabular-nums">{g.shows}</td>
                  <td className="text-right tabular-nums">
                    {g.expected.toLocaleString("en-IN")}{" "}
                    <span className="text-ink-3">/ {g.seats.toLocaleString("en-IN")}</span>
                  </td>
                  <td className="text-right tabular-nums">{g.busy}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <div>
            <h3 className="text-[15px] font-semibold">Likely to sell out</h3>
            {f.busiest.length ? (
              <ul className="divide-rule mt-3 flex flex-col divide-y text-[14px]">
                {f.busiest.map((b) => (
                  <li key={b.showId} className="flex items-baseline justify-between gap-3 py-2">
                    <span>
                      {b.film}{" "}
                      <span className="text-ink-3">
                        · {b.cinema} · {b.starts}
                      </span>
                    </span>
                    <span className="tabular-nums" title={`Based on ${BASIS[b.basis]}`}>
                      {b.expected}%
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-3 mt-3 text-[14px]">
                No show looks like selling out this week.
              </p>
            )}
          </div>
        </div>
      ) : (
        <EmptyState
          title="No shows scheduled"
          body="Add shows for the next week to see the forecast."
        />
      )}
    </Panel>
  );
}

const d = schema.brainDrafts;

async function Coupons() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return null;
  const rows = await db
    .select()
    .from(d)
    .where(and(eq(d.kind, "coupon"), eq(d.status, "pending")))
    .orderBy(d.createdAt)
    .limit(30);
  const canOffer = can(staff.role, "offers.write");
  return (
    <Panel
      title="Coupons for empty shows"
      meta={`${rows.length} suggested`}
      actions={
        canOffer ? (
          <ActBtn
            act={findEmptyShows}
            label="Find empty shows"
            busy="Looking…"
            success="Checked the next 48 hours."
          />
        ) : null
      }
    >
      {rows.length ? (
        <ul className="divide-rule flex flex-col divide-y">
          {rows.map((r) => {
            const p = r.payload as {
              film: string;
              cinema: string;
              startsAt: string;
              expected: number;
              sold: number;
              percent: number;
              code: string;
            };
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-[14px]"
              >
                <span className="min-w-[220px] flex-1">
                  {p.film}{" "}
                  <span className="text-ink-3">
                    · {p.cinema} · {fmtIST(p.startsAt, "EEE d MMM, h:mm a")}
                  </span>
                </span>
                <span className="text-ink-3 tabular-nums">
                  {p.sold}% sold, {p.expected}% expected
                </span>
                <Badge tone="caution">
                  {p.percent}% off · {p.code}
                </Badge>
                {canOffer ? (
                  <span className="flex gap-2">
                    <ActBtn
                      act={approveCoupon.bind(null, r.id)}
                      label="Create offer"
                      variant="primary"
                      success={`Offer ${p.code} is live.`}
                    />
                    <ActBtn
                      act={rejectDraft.bind(null, r.id, "coupon")}
                      label="Dismiss"
                      variant="ghost"
                      success="Dismissed."
                    />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          art="screen"
          title="No empty shows"
          body="Shows in the next two days look on track. Suggestions appear each morning."
        />
      )}
    </Panel>
  );
}

interface ComplaintTopic {
  topic: string;
  count: number;
  examples: string[];
}

async function Complaints() {
  const { allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return null;
  const [r] = await db
    .select()
    .from(schema.brainReports)
    .where(eq(schema.brainReports.kind, "complaints"))
    .orderBy(desc(schema.brainReports.createdAt))
    .limit(1);
  const cinemas =
    ((r?.data as { cinemas?: { cinema: string; total: number; topics: ComplaintTopic[] }[] }) ?? {})
      .cinemas ?? [];
  return (
    <Panel
      title="Complaints by cinema"
      meta={r ? `Week of ${r.period}` : "Weekly, every Monday"}
      actions={
        <ActBtn
          act={refreshComplaints}
          label="Refresh"
          busy="Reading chats…"
          success="Report updated."
        />
      }
    >
      {cinemas.length ? (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {cinemas.map((c) => (
            <section key={c.cinema} className="border-rule border p-4">
              <h3 className="flex items-baseline justify-between text-[15px] font-semibold">
                {c.cinema}{" "}
                <span className="text-ink-3 text-[13px] font-normal tabular-nums">{c.total}</span>
              </h3>
              <ul className="mt-3 flex flex-col gap-3 text-[14px]">
                {c.topics.map((t) => (
                  <li key={t.topic}>
                    <span className="capitalize">{t.topic}</span>{" "}
                    <span className="text-ink-3 tabular-nums">× {t.count}</span>
                    {t.examples[0] ? (
                      <p className="text-ink-3 mt-1 text-[13px]">&ldquo;{t.examples[0]}&rdquo;</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          art="inbox"
          title="No complaints this week"
          body="Upset chats, disputes and thumbs-down answers are counted here."
        />
      )}
    </Panel>
  );
}

type L10n = { en: string; hi: string; gu: string };

async function Content() {
  const { allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return null;
  const rows = await db
    .select()
    .from(d)
    .where(and(eq(d.kind, "content"), eq(d.status, "pending")))
    .orderBy(desc(d.createdAt))
    .limit(12);
  return (
    <Panel
      title="Film copy drafts"
      meta="Summary and social caption in three languages"
      actions={
        <ActBtn
          act={draftContentNow}
          label="Draft for new films"
          busy="Drafting…"
          success="Drafts added."
        />
      }
    >
      {rows.length ? (
        <ul className="grid gap-6 lg:grid-cols-2">
          {rows.map((r) => {
            const p = r.payload as { title: string; summary: L10n; caption: L10n };
            return (
              <li key={r.id} className="border-rule border p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">{p.title}</h3>
                  <Badge>{r.source === "ai" ? "Written by AI" : "From template"}</Badge>
                </div>
                <dl className="mt-3 grid gap-3 text-[14px]">
                  {(["en", "hi", "gu"] as const).map((l) => (
                    <div key={l} lang={l}>
                      <dt className="micro text-ink-3">
                        {l === "en" ? "English" : l === "hi" ? "Hindi" : "Gujarati"}
                      </dt>
                      <dd className="mt-1">{p.summary[l]}</dd>
                      <dd className="text-ink-2 mt-1">{p.caption[l]}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex gap-2">
                  <ActBtn
                    act={approveContent.bind(null, r.id)}
                    label="Approve"
                    variant="primary"
                    success="Approved for posting."
                  />
                  <ActBtn
                    act={rejectDraft.bind(null, r.id, "content")}
                    label="Dismiss"
                    variant="ghost"
                    success="Dismissed."
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          title="No drafts waiting"
          body="New films get a summary and caption draft each night."
        />
      )}
    </Panel>
  );
}
