"use client";
import { useState } from "react";
import { Btn, Field, Input, Textarea } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";
import { approveFaqDraft, approveTranslation, rejectDraft } from "./actions";

export function FaqDraftForm({
  id,
  question,
  answer,
}: {
  id: string;
  question: string;
  answer: string;
}) {
  const { pending, run, fields } = useAction();
  const [q, setQ] = useState(question);
  const [a, setA] = useState(answer);
  return (
    <form
      className="mt-4 grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => approveFaqDraft({ id, question: q, answer: a }), {
          success: "FAQ added. Hindi and Gujarati drafts follow tonight.",
        });
      }}
    >
      <Field label="Question" htmlFor={`q-${id}`} error={fields.question}>
        <Input id={`q-${id}`} value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} />
      </Field>
      <Field
        label="Answer"
        htmlFor={`a-${id}`}
        error={fields.answer}
        hint={
          answer
            ? "Drafted from the policies. Check every fact."
            : "No draft: the policies don't cover this. Write it yourself."
        }
      >
        <Textarea
          id={`a-${id}`}
          rows={3}
          value={a}
          onChange={(e) => setA(e.target.value)}
          maxLength={1500}
        />
      </Field>
      <div className="flex gap-2">
        <Btn type="submit" variant="primary" size="sm" disabled={pending || !a.trim()}>
          Approve as FAQ
        </Btn>
        <Btn
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(() => rejectDraft(id, "faq"), { success: "Draft dismissed." })}
        >
          Dismiss
        </Btn>
      </div>
    </form>
  );
}

export function TranslationForm({
  id,
  text,
  lang,
  label,
}: {
  id: string;
  text: string;
  lang: string;
  label: string;
}) {
  const { pending, run, fields } = useAction();
  const [t, setT] = useState(text);
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => approveTranslation({ id, text: t }), { success: "Translation saved." });
      }}
    >
      <Field label={label} htmlFor={`t-${id}`} error={fields.text}>
        <Textarea
          id={`t-${id}`}
          lang={lang}
          rows={2}
          value={t}
          onChange={(e) => setT(e.target.value)}
          maxLength={1500}
          placeholder="Needs a translator"
        />
      </Field>
      <div className="flex gap-2">
        <Btn type="submit" size="sm" variant="primary" disabled={pending || !t.trim()}>
          Approve
        </Btn>
        <Btn
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(() => rejectDraft(id, "translation"), { success: "Draft dismissed." })}
        >
          Dismiss
        </Btn>
      </div>
    </form>
  );
}
