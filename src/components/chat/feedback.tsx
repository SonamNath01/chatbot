"use client";

import { useEffect, useState } from "react";
import { useChatCtx } from "./context";
import { fill } from "./format";
import { agoLabel, sourceOf } from "./flow";
import { ThumbIcon } from "./icons";
import type { UiMessage } from "./types";

function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

/** "From live seat data, updated 1 minute ago" under tool-backed answers. */
export function SourceTag({ m }: { m: UiMessage }) {
  const { t, locale } = useChatCtx();
  const now = useNow();
  const s = sourceOf(m);
  if (!s) return null;
  const ago = agoLabel(now - new Date(s.asOf).getTime(), locale, t.mx.justNow);
  return (
    <p className="c-src">
      <i aria-hidden />
      {t.mx.src[s.source]}, {fill(t.mx.updated, { ago })}
    </p>
  );
}

type Reason = "wrong" | "unclear" | "unhelpful" | "other";

/** Thumbs up/down on an answer; thumbs down opens a short report that staff see in admin. */
export function Feedback({ m }: { m: UiMessage }) {
  const { t, chat } = useChatCtx();
  const [rating, setRating] = useState<"up" | "down" | null>(null);
  const [state, setState] = useState<"idle" | "form" | "sending" | "sent" | "error">("idle");
  const [reason, setReason] = useState<Reason>("wrong");
  const [note, setNote] = useState("");

  const send = async (r: "up" | "down", extra?: { reason: Reason; note: string }) => {
    setRating(r);
    setState("sending");
    const res = await fetch(`/api/chat/${chat.conversationId}/feedback`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messageId: m.id,
        rating: r,
        ...(extra ? { reason: extra.reason, note: extra.note || undefined } : {}),
      }),
    }).catch(() => null);
    setState(res?.ok ? "sent" : "error");
  };

  return (
    <div className="c-fb">
      <div className="c-fb-row">
        <button
          type="button"
          className="c-ib c-ib-s"
          aria-label={t.mx.helpful}
          aria-pressed={rating === "up"}
          disabled={state === "sending"}
          onClick={() => send("up")}
        >
          <ThumbIcon />
        </button>
        <button
          type="button"
          className="c-ib c-ib-s"
          aria-label={t.mx.notHelpful}
          aria-pressed={rating === "down"}
          aria-expanded={state === "form"}
          disabled={state === "sending"}
          onClick={() => {
            setRating("down");
            setState("form");
          }}
        >
          <ThumbIcon down />
        </button>
        {state === "sent" ? (
          <span role="status" className="c-fb-ok">
            {rating === "down" ? t.mx.reportThanks : t.mx.thanks}
          </span>
        ) : state === "error" ? (
          <span role="alert" className="c-fb-ok" data-tone="err">
            {t.errorGeneric}
          </span>
        ) : null}
      </div>
      {state === "form" ? (
        <form
          className="c-report"
          onSubmit={(e) => {
            e.preventDefault();
            void send("down", { reason, note });
          }}
        >
          <p className="c-title">{t.mx.reportTitle}</p>
          <div className="c-reasons" role="radiogroup" aria-label={t.mx.reportTitle}>
            {(Object.keys(t.mx.reasons) as Reason[]).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                className="c-chip"
                onClick={() => setReason(r)}
              >
                {t.mx.reasons[r]}
              </button>
            ))}
          </div>
          <textarea
            className="c-input c-area"
            rows={2}
            maxLength={500}
            value={note}
            placeholder={t.mx.reportNote}
            aria-label={t.mx.reportNote}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="c-row-btns">
            <button type="button" className="c-ghost" onClick={() => setState("idle")}>
              {t.cancel}
            </button>
            <button type="submit" className="c-mini">
              {t.mx.reportSend}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
