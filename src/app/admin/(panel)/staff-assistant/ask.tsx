"use client";
import { useState } from "react";
import { Btn, Field, Textarea } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";
import type { StaffAnswer } from "@/lib/ai/assist";
import { askStaffAssistant } from "../assist/actions";

const EXAMPLES = [
  "When can a customer cancel for a full refund?",
  "A payment was taken but no ticket came. What do I do?",
  "Can a 12 year old watch an A film?",
];

export function StaffAsk() {
  const { pending, run, fields } = useAction();
  const [q, setQ] = useState("");
  const [a, setA] = useState<StaffAnswer | null>(null);
  const ask = (text: string) =>
    run(() => askStaffAssistant(text), { refresh: false, onOk: (r) => setA(r ?? null) });
  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_3fr]">
      <form
        className="grid min-w-0 content-start gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <Field label="Your question" htmlFor="staff-q" error={fields.question}>
          <Textarea
            id="staff-q"
            rows={3}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={500}
            placeholder="What does the policy say about…"
          />
        </Field>
        <div>
          <Btn type="submit" variant="primary" disabled={pending || q.trim().length < 3}>
            {pending ? "Looking it up…" : "Ask"}
          </Btn>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <li key={e}>
              <button
                type="button"
                className="hover:bg-paper-3 rounded-xs px-3 py-1.5 text-left text-[13px] transition-colors"
                onClick={() => {
                  setQ(e);
                  ask(e);
                }}
              >
                {e}
              </button>
            </li>
          ))}
        </ul>
      </form>
      <section aria-live="polite" className="border-rule min-h-[200px] min-w-0 border p-5">
        {a ? (
          <>
            <p className="text-[15px] whitespace-pre-wrap">{a.answer}</p>
            {a.sources.length ? (
              <ol className="mt-5 flex list-decimal flex-col gap-3 pl-5 text-[13.5px]">
                {a.sources.map((s) => (
                  <li key={s.title}>
                    <span className="font-semibold">{s.title}</span>
                    <p className="text-ink-3 mt-1 line-clamp-3">{s.body}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            <p className="text-ink-3 mt-5 text-[12px]">
              {a.source === "ai"
                ? "Written by AI from the sources above."
                : "Quoted from the best matching source."}
            </p>
          </>
        ) : (
          <p className="text-ink-3 text-[14px]">
            Answers come only from the FAQs, cancellation policy, refund rules and box-office
            procedures, with the source shown.
          </p>
        )}
      </section>
    </div>
  );
}
