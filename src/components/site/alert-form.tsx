"use client";
import { useActionState, useEffect, useId } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { subscribeAlert, type FormState } from "./actions";

/** Mobile + explicit consent sign-up for "bookings open" and re-release alerts. */
export function AlertForm({
  kind,
  filmId,
  consentText,
  locale,
  t,
  onDone,
}: {
  kind: "bookings_open" | "re_release";
  filmId?: string;
  consentText: string;
  locale: Locale;
  t: SiteMessages["more"]["alert"];
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribeAlert, {
    status: "idle",
  });
  const id = useId();
  const done = state.status === "done";
  useEffect(() => {
    if (done) onDone?.();
  }, [done, onDone]);
  const bad = state.fields ?? [];
  const mobileError = bad.includes("mobile") ? t.invalid : null;
  const consentError = bad.includes("consent") ? t.needConsent : null;
  return (
    <form action={action} noValidate className="mt-4 grid gap-4">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="filmId" value={filmId ?? ""} />
      <input type="hidden" name="consentText" value={consentText} />
      <input type="hidden" name="language" value={locale} />
      <Field
        id={`${id}-m`}
        name="mobile"
        label={t.mobile}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={t.placeholder}
        required
        disabled={done}
        error={mobileError}
        hint={done ? undefined : t.mobileHint}
      />
      <label className="flex cursor-pointer items-start gap-3 text-[14.5px] leading-snug">
        <input
          type="checkbox"
          name="consent"
          required
          disabled={done}
          aria-invalid={!!consentError}
          aria-describedby={consentError ? `${id}-c` : undefined}
          className="accent-amber mt-0.5 size-5 shrink-0"
        />
        <span className="text-fg-2">{consentText}</span>
      </label>
      {consentError && (
        <p id={`${id}-c`} role="alert" className="text-coral -mt-2 text-[14px]">
          {consentError}
        </p>
      )}
      <p role="status" className={done ? "text-sage text-[14.5px] font-[560]" : "sr-only"}>
        {done ? (kind === "re_release" ? t.doneClassics : t.done) : ""}
      </p>
      {state.status === "error" && (
        <p role="alert" className="text-coral text-[14px]">
          {t.error}
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        disabled={done}
        state={pending ? "loading" : done ? "success" : "idle"}
        className="justify-self-start"
      >
        {t.submit}
      </Button>
    </form>
  );
}
