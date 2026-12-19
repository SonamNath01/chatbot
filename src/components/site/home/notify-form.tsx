"use client";
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import type { SiteMessages } from "@/messages/site";
import { notifyMe, type NotifyState } from "../actions";

export function NotifyForm({ filmId, t }: { filmId: string; t: SiteMessages["home"] }) {
  const [state, action, pending] = useActionState<NotifyState, FormData>(notifyMe, {
    status: "idle",
  });
  const id = useId();
  const msg =
    state.status === "invalid"
      ? t.notifyInvalid
      : state.status === "error"
        ? t.notifyError
        : state.status === "done"
          ? t.notifyDone
          : null;
  return (
    <form action={action} className="mt-5" noValidate>
      <input type="hidden" name="filmId" value={filmId} />
      <label htmlFor={id} className="micro text-ink-3">
        {t.notifyLabel}
      </label>
      <div className="mt-1.5 flex items-end gap-3">
        <input
          id={id}
          name="contact"
          required
          autoComplete="email"
          inputMode="email"
          placeholder={t.notifyPlaceholder}
          disabled={state.status === "done"}
          aria-invalid={state.status === "invalid" || undefined}
          aria-describedby={msg ? `${id}-msg` : undefined}
          className="border-rule-strong placeholder:text-ink-3/70 focus:border-ink aria-invalid:border-exit h-11 min-w-0 flex-1 border-b bg-transparent text-[16px] transition-colors outline-none disabled:opacity-60"
        />
        <Button
          type="submit"
          variant="outline"
          state={pending ? "loading" : state.status === "done" ? "success" : "idle"}
        >
          {t.notify}
        </Button>
      </div>
      <p
        id={`${id}-msg`}
        role={state.status === "done" ? "status" : "alert"}
        className={`mt-2 min-h-5 text-sm ${state.status === "done" ? "text-go" : "text-exit"}`}
      >
        {msg}
      </p>
    </form>
  );
}
