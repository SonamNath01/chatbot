"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { useChatCtx } from "../context";
import { fill } from "../format";

export function HandoffCard({ status, staffName }: { status: "waiting" | "joined" | "returned" | "callback"; staffName?: string }) {
  const { t, reduced } = useChatCtx();
  const text = status === "waiting" ? t.handoffWaiting : status === "joined" ? fill(t.handoffJoined, { name: staffName ?? "Priya" }) : status === "returned" ? t.handoffReturned : t.handoffCallback;
  return (
    <div className="flex items-center gap-3 py-1" role="status">
      <span className="h-px flex-1 bg-rule" />
      <span className="micro flex items-center gap-2 text-ink-2">
        <span className="relative flex h-2 w-2">
          {status === "waiting" && !reduced ? <motion.span className="absolute inset-0 rounded-full bg-caution" animate={{ scale: [1, 2.2], opacity: [0.6, 0] }} transition={{ repeat: Infinity, duration: 1.4 }} /> : null}
          <span className={`relative h-2 w-2 rounded-full ${status === "joined" ? "bg-go" : status === "waiting" ? "bg-caution" : "bg-ink-3"}`} />
        </span>
        {text}
      </span>
      <span className="h-px flex-1 bg-rule" />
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
      className="border border-rule bg-paper-2 p-3.5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setState("sending");
        const r = await chat.requestHandoff("Callback requested (out of hours)", phone);
        setState(r.ok ? "done" : "error");
      }}
    >
      <p className="font-display text-[19px] leading-tight">{t.callbackTitle}</p>
      <p className="mt-1 text-[12.5px] text-ink-2">{t.callbackBody}</p>
      <label className="micro mt-3 block text-ink-3" htmlFor="ivl-callback-phone">
        {t.callbackPhone}
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="ivl-callback-phone"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="98xxxxxx10"
          className="h-10 min-w-0 flex-1 rounded-xs border border-rule-strong bg-paper px-3 font-mono text-[14px] outline-none focus:border-ink"
        />
        <button type="submit" disabled={!valid || state === "sending"} className="h-10 rounded-xs bg-ink px-3 text-[13px] font-medium text-paper disabled:opacity-45">
          {t.callbackSubmit}
        </button>
      </div>
      {state === "error" ? <p className="mt-2 text-[12px] text-exit">{t.errorGeneric}</p> : null}
    </form>
  );
}
