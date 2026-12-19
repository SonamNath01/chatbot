"use client";

import { useState } from "react";
import { useChatCtx } from "../context";
import { fill } from "../format";
import { CheckIcon, PersonIcon } from "../icons";

export function HandoffCard({
  status,
  staffName,
}: {
  status: "waiting" | "joined" | "returned" | "callback";
  staffName?: string;
}) {
  const { t } = useChatCtx();
  const name = staffName ?? "Priya";
  const text =
    status === "waiting"
      ? t.handoffWaiting
      : status === "joined"
        ? fill(t.handoffJoined, { name })
        : status === "returned"
          ? t.handoffReturned
          : t.handoffCallback;
  return (
    <div className="c-hand" role="status">
      <span>
        <i
          data-tone={status === "waiting" ? "wait" : status === "returned" ? "off" : undefined}
          aria-hidden
        >
          {status === "joined" ? (
            name.charAt(0)
          ) : status === "callback" ? (
            <CheckIcon />
          ) : (
            <PersonIcon />
          )}
        </i>
        {text}
      </span>
    </div>
  );
}

export function CallbackForm() {
  const { t, chat } = useChatCtx();
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  if (state === "done") return <HandoffCard status="callback" />;
  const valid = phone.replace(/\D/g, "").length >= 10;
  return (
    <form
      className="c-card"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setState("sending");
        const r = await chat.requestHandoff("Callback requested (out of hours)", phone);
        setState(r.ok ? "done" : "error");
      }}
    >
      <p className="c-title">{t.callbackTitle}</p>
      <p className="c-sub">{t.callbackBody}</p>
      <label className="c-label" htmlFor="ivl-callback-phone">
        {t.callbackPhone}
      </label>
      <div className="flex gap-2">
        <input
          id="ivl-callback-phone"
          className="c-input"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="98xxxxxx10"
        />
        <button
          type="submit"
          className="c-btn"
          style={{ height: 44 }}
          disabled={!valid || state === "sending"}
        >
          {t.callbackSubmit}
        </button>
      </div>
      {state === "error" ? (
        <p className="c-hint mt-2 mb-0" role="alert">
          {t.errorGeneric}
        </p>
      ) : null}
    </form>
  );
}
