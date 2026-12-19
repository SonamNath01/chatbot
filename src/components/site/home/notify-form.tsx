"use client";
import { useActionState, useEffect, useId } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { SiteMessages } from "@/messages/site";
import { notifyMe, type NotifyState } from "../actions";

export function NotifyForm({
  filmId,
  t,
  onDone,
}: {
  filmId: string;
  t: SiteMessages["home"];
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<NotifyState, FormData>(notifyMe, {
    status: "idle",
  });
  const id = useId();
  const done = state.status === "done";
  useEffect(() => {
    if (done) onDone?.();
  }, [done, onDone]);
  const error =
    state.status === "invalid" ? t.notifyInvalid : state.status === "error" ? t.notifyError : null;
  return (
    <form action={action} className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
      <input type="hidden" name="filmId" value={filmId} />
      <Field
        id={id}
        name="contact"
        label={t.notifyLabel}
        required
        autoComplete="email"
        inputMode="email"
        placeholder={t.notifyPlaceholder}
        disabled={done}
        error={error}
        hint={done ? t.notifyDone : undefined}
        className="min-w-0 flex-1"
      />
      <p role="status" className="sr-only">
        {done ? t.notifyDone : ""}
      </p>
      <Button
        type="submit"
        variant="primary"
        state={pending ? "loading" : done ? "success" : "idle"}
        className={`min-w-[136px] ${error || done ? "sm:mb-7" : ""}`}
      >
        {t.notify}
      </Button>
    </form>
  );
}
