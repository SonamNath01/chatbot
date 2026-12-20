import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { Badge, Denied, EmptyState, PageHeader, Panel, Skeleton } from "@/components/admin/ui";
import { whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";
import { ActBtn } from "../languages/ui";
import { runFaqLearning } from "./actions";
import { FaqDraftForm, TranslationForm } from "./ui";

export const metadata: Metadata = { title: "FAQ learning" };

export default function FaqLearningPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="FAQ learning"
        description="Questions Maxi couldn't answer, grouped by meaning, with a draft answer from the policies. Nothing reaches customers until someone approves it."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[520px]" />}>
        <Drafts />
      </Suspense>
    </>
  );
}

const d = schema.brainDrafts;
const LANG: Record<string, string> = { hi: "Hindi", gu: "Gujarati" };

async function Drafts() {
  const { staff, allowed } = await pageStaffWith("bot.write");
  if (!allowed) return <Denied what="FAQ learning" />;
  const [faqs, translations] = await Promise.all([
    db
      .select()
      .from(d)
      .where(and(eq(d.kind, "faq"), eq(d.status, "pending")))
      .orderBy(desc(d.createdAt))
      .limit(40),
    db
      .select()
      .from(d)
      .where(and(eq(d.kind, "translation"), eq(d.status, "pending")))
      .orderBy(desc(d.createdAt))
      .limit(60),
  ]);
  return (
    <div className="mt-8 flex flex-col gap-10">
      <Panel
        title="Unanswered questions"
        meta={`${faqs.length} waiting`}
        actions={
          can(staff.role, "bot.write") ? (
            <ActBtn
              act={runFaqLearning}
              label="Check last 7 days"
              busy="Checking…"
              success="Checked recent chats."
            />
          ) : null
        }
      >
        {faqs.length ? (
          <ul className="divide-rule flex flex-col divide-y" data-testid="faq-drafts">
            {faqs.map((r) => {
              const p = r.payload as {
                question: string;
                answer: string;
                examples: string[];
                asks: number;
              };
              return (
                <li key={r.id} className="py-5 first:pt-0">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <Badge tone="caution">Asked {p.asks} times</Badge>
                    <Badge>{r.source === "ai" ? "Drafted answer" : "Needs an answer"}</Badge>
                    <span className="text-ink-3">{whenShort(r.createdAt)}</span>
                  </div>
                  <details className="text-ink-2 mt-2 text-[13.5px]">
                    <summary className="cursor-pointer">How customers asked it</summary>
                    <ul className="mt-2 list-disc pl-5">
                      {p.examples.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  </details>
                  <FaqDraftForm id={r.id} question={p.question} answer={p.answer} />
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            art="inbox"
            title="Nothing new to learn"
            body="Questions show up here once two or more customers ask something the FAQs don't cover."
          />
        )}
      </Panel>

      <Panel title="Translations" meta={`${translations.length} waiting`}>
        <p className="text-ink-2 mb-5 max-w-2xl text-[14px]">
          New FAQs and offers written only in English get Hindi and Gujarati drafts each night. With
          the AI off they arrive empty for a translator.
        </p>
        {translations.length ? (
          <ul className="grid gap-6 md:grid-cols-2">
            {translations.map((r) => {
              const p = r.payload as {
                entity: string;
                field: string;
                lang: string;
                source: string;
                text: string;
              };
              return (
                <li key={r.id} className="border-rule border p-4">
                  <p className="micro text-ink-3">
                    {p.entity} {p.field}
                  </p>
                  <p className="mt-2 mb-3 text-[14px]">{p.source}</p>
                  <TranslationForm
                    id={r.id}
                    text={p.text}
                    lang={p.lang}
                    label={LANG[p.lang] ?? p.lang}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            art="reel"
            title="All translated"
            body="Every FAQ and offer has Hindi and Gujarati text."
          />
        )}
      </Panel>
    </div>
  );
}
