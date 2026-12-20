import type { Metadata } from "next";
import Link from "next/link";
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
import { pageStaffWith } from "@/lib/admin/guard";
import { lowScores, qualitySummary } from "@/lib/ai/quality";
import { ActBtn } from "../languages/ui";
import { scoreYesterday } from "./actions";

export const metadata: Metadata = { title: "Chat quality" };

export default function QualityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Chat quality"
        description="Each morning a sample of yesterday's chats is scored for accuracy, tone and whether the customer got what they came for. With the AI off, scores come from fixed rules."
        actions={
          <ActBtn
            act={scoreYesterday}
            label="Score yesterday now"
            busy="Scoring…"
            success="Scores saved."
          />
        }
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[420px]" />}>
        <Scores />
      </Suspense>
    </>
  );
}

const tone = (n: number) => (n >= 85 ? "go" : n >= 70 ? "caution" : "exit");

async function Scores() {
  const { allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="chat quality" />;
  const [days, low] = await Promise.all([qualitySummary(14), lowScores(15)]);
  if (!days.length)
    return (
      <div className="mt-8">
        <EmptyState
          title="No scores yet"
          body="The first scores appear after the nightly job runs, or score yesterday now."
        />
      </div>
    );
  return (
    <div className="mt-8 grid gap-8 xl:grid-cols-[3fr_2fr]">
      <Panel title="Last 14 days" className="min-w-0">
        <Table>
          <thead>
            <tr>
              <th>Day</th>
              <th className="text-right">Chats</th>
              <th className="text-right">Overall</th>
              <th className="text-right">Accuracy</th>
              <th className="text-right">Tone</th>
              <th className="text-right">Resolved</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td>
                <td className="text-right tabular-nums">{d.chats}</td>
                <td className="text-right">
                  <Badge tone={tone(d.overall)}>{d.overall}</Badge>
                </td>
                <td className="text-right tabular-nums">{d.accuracy}</td>
                <td className="text-right tabular-nums">{d.tone}</td>
                <td className="text-right tabular-nums">{d.resolution}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
      <Panel title="Chats to look at" meta="Scored under 70" className="min-w-0">
        {low.length ? (
          <ul className="divide-rule flex flex-col divide-y text-[14px]">
            {low.map((s) => (
              <li key={s.id} className="py-3">
                <div className="flex items-center gap-2">
                  <Badge tone={tone(s.overall)}>{s.overall}</Badge>
                  <span className="text-ink-3">{s.day}</span>
                  <span className="text-ink-3">{s.judge === "ai" ? "AI judge" : "Rules"}</span>
                  <Link
                    href={`/admin/conversations/${s.conversationId}`}
                    className="ml-auto underline underline-offset-4"
                  >
                    Replay
                  </Link>
                </div>
                {s.notes.length ? <p className="text-ink-2 mt-1">{s.notes.join(" · ")}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-3 text-[14px]">Nothing under 70 lately.</p>
        )}
      </Panel>
    </div>
  );
}
