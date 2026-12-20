"use client";
import { useState } from "react";
import { Btn, Field, Input, Textarea } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";
import type { ActionResult } from "@/lib/admin/guard";
import type { LangCode } from "@/lib/i18n/languages";
import { saveIslVideo, signOffLanguage } from "./actions";

/** A button that runs one bound server action, with a pending state and a toast. */
export function ActBtn({
  act,
  label,
  busy,
  success,
  variant = "outline",
}: {
  act: () => Promise<ActionResult<unknown>>;
  label: string;
  busy?: string;
  success?: string;
  variant?: "primary" | "outline" | "ghost" | "danger";
}) {
  const { pending, run } = useAction();
  return (
    <Btn
      size="sm"
      variant={variant}
      disabled={pending}
      aria-busy={pending}
      onClick={() => run(act, { success })}
    >
      {pending ? (busy ?? "Working…") : label}
    </Btn>
  );
}

export function SignOffForm({ code, disabled }: { code: LangCode; disabled: boolean }) {
  const { pending, run, fields } = useAction();
  const [reviewer, setReviewer] = useState("");
  const [note, setNote] = useState("");
  return (
    <form
      className="grid gap-3 md:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => signOffLanguage({ code, reviewer, note: note || undefined }), {
          success: "Language is live in the chat menu.",
        });
      }}
    >
      <Field
        label="Native reviewer"
        htmlFor="reviewer"
        error={fields.reviewer}
        hint="Full name of the person who read every string."
      >
        <Input
          id="reviewer"
          value={reviewer}
          onChange={(e) => setReviewer(e.target.value)}
          maxLength={80}
          required
        />
      </Field>
      <Field label="Note" htmlFor="note" hint="Optional: what they changed or flagged.">
        <Textarea
          id="note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={400}
        />
      </Field>
      <Btn type="submit" variant="primary" disabled={pending || disabled}>
        {pending ? "Signing off…" : "Sign off and go live"}
      </Btn>
    </form>
  );
}

export function IslForm({
  faqId,
  url,
  question,
}: {
  faqId: string;
  url: string;
  question: string;
}) {
  const { pending, run, fields } = useAction();
  const [v, setV] = useState(url);
  const id = `isl-${faqId}`;
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_240px] md:items-start">
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveIslVideo({ faqId, url: v.trim() }), {
            success: v.trim() ? "Video saved." : "Video removed.",
          });
        }}
      >
        <Field
          label={question}
          htmlFor={id}
          error={fields.url}
          hint="HTTPS link to an MP4 or WebM clip, signed in Indian Sign Language."
        >
          <Input
            id={id}
            type="url"
            inputMode="url"
            placeholder="https://…/refunds-isl.mp4"
            value={v}
            onChange={(e) => setV(e.target.value)}
          />
        </Field>
        <div>
          <Btn type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save video"}
          </Btn>
        </div>
      </form>
      {url ? (
        <video
          src={url}
          controls
          preload="metadata"
          className="border-rule bg-paper-2 aspect-video w-full border"
          aria-label={`Sign language answer: ${question}`}
        />
      ) : (
        <div className="border-rule-strong text-ink-3 flex aspect-video w-full items-center justify-center border border-dashed px-4 text-center text-[13px]">
          No video yet. Film a signer answering this FAQ.
        </div>
      )}
    </div>
  );
}
