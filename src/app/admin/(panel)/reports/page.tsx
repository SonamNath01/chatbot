import { desc, eq, getTableColumns, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { Badge, Denied, EmptyState, PageHeader, Skeleton } from "@/components/admin/ui";
import { whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { ReportReply } from "./reply";

export const metadata: Metadata = { title: "Answer reports" };

const REASON: Record<string, string> = {
  wrong: "Wrong information",
  unclear: "Hard to understand",
  unhelpful: "Didn't help",
  other: "Something else",
};

export default function ReportsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Answer reports"
        description="Answers customers marked as wrong or unhelpful. Reply within 24 hours: your reply appears in their chat."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[420px]" />}>
        <Reports />
      </Suspense>
    </>
  );
}

async function Reports() {
  const { allowed } = await pageStaffWith("inbox");
  if (!allowed) return <Denied what="answer reports" />;
  const f = schema.chatFeedback;
  const [rows, [ups]] = await Promise.all([
    db
      .select({
        ...getTableColumns(f),
        late: sql<boolean>`${f.status} = 'open' and ${f.createdAt} < now() - interval '24 hours'`,
      })
      .from(f)
      .where(eq(f.rating, "down"))
      .orderBy(sql`${f.status} = 'open' desc`, desc(f.createdAt))
      .limit(100),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(f)
      .where(eq(f.rating, "up")),
  ]);
  if (!rows.length)
    return (
      <div className="mt-8">
        <EmptyState
          title="No reports yet"
          body={`Customers have said ${ups.n} answers were helpful.`}
          art="inbox"
        />
      </div>
    );
  return (
    <ul className="mt-8 grid gap-4" data-testid="reports">
      {rows.map((r) => {
        const late = r.late;
        return (
          <li
            key={r.id}
            className="bg-paper-2 rounded-[18px] p-5 shadow-[inset_0_0_0_1px_var(--color-line)]"
          >
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <Badge tone={r.status === "open" ? (late ? "exit" : "caution") : "go"}>
                {r.status === "open"
                  ? late
                    ? "Over 24 h"
                    : "Open"
                  : r.status === "replied"
                    ? "Replied"
                    : "Closed"}
              </Badge>
              <span className="font-semibold">{r.reason ? REASON[r.reason] : "Thumbs down"}</span>
              <span className="text-fg-3">{whenShort(r.createdAt)}</span>
              <Link
                href={`/admin/inbox?c=${r.conversationId}`}
                className="ml-auto underline underline-offset-4"
              >
                Open conversation
              </Link>
            </div>
            <blockquote className="text-fg-2 mt-3 border-l-2 border-[var(--color-line-2)] pl-3 text-[14.5px] whitespace-pre-wrap">
              {r.answer || "(card only)"}
            </blockquote>
            {r.note ? <p className="mt-3 text-[14.5px]">&ldquo;{r.note}&rdquo;</p> : null}
            {r.staffReply ? (
              <p className="text-sage mt-3 text-[14px]">Reply: {r.staffReply}</p>
            ) : null}
            {r.status === "open" ? <ReportReply id={r.id} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
