"use client";

import { useState } from "react";
import { useChatCtx } from "./context";
import { fill, mmss } from "./format";
import { transcriptText } from "./flow";
import { CloseIcon, SearchIcon, WifiOffIcon } from "./icons";
import { useCountdown } from "./cards/order";

/** Seats → Details → Pay → Ticket, with the seat-hold countdown while seats are held. */
export function Progress({ step, holdExpiresAt }: { step: number; holdExpiresAt: string | null }) {
  const { t } = useChatCtx();
  const left = useCountdown(step < 3 ? holdExpiresAt : null);
  const showHold = step < 3 && holdExpiresAt;
  return (
    <div className="c-progress">
      <ol aria-label={fill(t.mx.stepOf, { n: step + 1, name: t.mx.steps[step] })}>
        {t.mx.steps.map((s, i) => (
          <li
            key={s}
            data-state={i < step ? "done" : i === step ? "now" : undefined}
            aria-current={i === step ? "step" : undefined}
          >
            <i aria-hidden />
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {showHold ? (
        <p
          className="c-held"
          role="timer"
          aria-live="off"
          data-tone={left <= 30_000 ? "low" : left <= 120_000 ? "hot" : undefined}
        >
          {left > 0 ? fill(t.holdEndsIn, { time: mmss(left) }) : t.holdExpired}
        </p>
      ) : null}
    </div>
  );
}

export function Banner({
  children,
  actions,
  tone,
  icon,
}: {
  children: React.ReactNode;
  actions?: React.ReactNode;
  tone?: "warn";
  icon?: React.ReactNode;
}) {
  return (
    <div className="c-banner" data-tone={tone} role="status">
      {icon}
      <p>{children}</p>
      {actions ? <div>{actions}</div> : null}
    </div>
  );
}

export function OfflineBanner({ queued }: { queued: number }) {
  const { t, chat } = useChatCtx();
  return (
    <Banner
      tone="warn"
      icon={<WifiOffIcon />}
      actions={
        queued ? (
          <button type="button" className="c-ghost" onClick={() => void chat.flush()}>
            {t.mx.retryNow}
          </button>
        ) : null
      }
    >
      {t.mx.offline}
    </Banner>
  );
}

export function AgentPicker({ onDone, closed }: { onDone: () => void; closed: React.ReactNode }) {
  const { t, chat } = useChatCtx();
  const [reason, setReason] = useState(t.mx.handoffReasons[0]);
  return (
    <form
      className="c-sheetp"
      onSubmit={async (e) => {
        e.preventDefault();
        onDone();
        await chat.requestHandoff(reason);
      }}
    >
      <p className="c-title">{t.mx.handoffTitle}</p>
      {closed}
      <div className="c-reasons" role="radiogroup" aria-label={t.mx.handoffTitle}>
        {t.mx.handoffReasons.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === r}
            className="c-chip"
            onClick={() => setReason(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="c-row-btns">
        <button type="button" className="c-ghost" onClick={onDone}>
          {t.cancel}
        </button>
        <button type="submit" className="c-mini" autoFocus>
          {t.mx.handoffSend}
        </button>
      </div>
    </form>
  );
}

export function TranscriptForm({ onDone }: { onDone: () => void }) {
  const { t, chat } = useChatCtx();
  const [via, setVia] = useState<"email" | "whatsapp">("email");
  const [to, setTo] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "off" | "error">("idle");
  const viaLabel = via === "email" ? t.mx.transcriptEmail : t.mx.transcriptWhatsApp;
  const download = () => {
    const blob = new Blob([transcriptText(chat.messages, { you: t.you, bot: t.mx.name })], {
      type: "text/plain",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "maxi-chat.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <form
      className="c-sheetp"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!chat.conversationId || !to.trim()) return;
        setState("sending");
        const res = await fetch(`/api/chat/${chat.conversationId}/transcript`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ via, to }),
        }).catch(() => null);
        const j = res?.ok ? ((await res.json()) as { sent: boolean }) : null;
        setState(!j ? "error" : j.sent ? "sent" : "off");
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="c-title">{t.mx.transcript}</p>
        <button type="button" className="c-ib c-ib-s" aria-label={t.close} onClick={onDone}>
          <CloseIcon />
        </button>
      </div>
      <div className="c-reasons" role="radiogroup" aria-label={t.mx.transcript}>
        {(["email", "whatsapp"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={via === v}
            className="c-chip"
            onClick={() => {
              setVia(v);
              setState("idle");
            }}
          >
            {v === "email" ? t.mx.transcriptEmail : t.mx.transcriptWhatsApp}
          </button>
        ))}
      </div>
      <label className="c-label" htmlFor="ivl-transcript-to">
        {via === "email" ? t.mx.transcriptTo : t.mx.transcriptPhone}
      </label>
      <div className="flex gap-2">
        <input
          id="ivl-transcript-to"
          className="c-input"
          type={via === "email" ? "email" : "tel"}
          inputMode={via === "email" ? "email" : "tel"}
          autoComplete={via === "email" ? "email" : "tel"}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          required
        />
        <button type="submit" className="c-btn" disabled={state === "sending"}>
          {t.mx.transcriptSend}
        </button>
      </div>
      {state === "sent" ? (
        <p className="c-ok" role="status">
          {fill(t.mx.transcriptSent, { via: viaLabel })}
        </p>
      ) : state === "off" || state === "error" ? (
        <p className="c-hint mt-2" role="alert">
          {state === "off" ? fill(t.mx.transcriptOff, { via: viaLabel }) : t.errorGeneric}
        </p>
      ) : null}
      <button type="button" className="c-link mt-3" onClick={download}>
        {t.mx.download}
      </button>
    </form>
  );
}

export function SearchBar({
  q,
  setQ,
  count,
  onClose,
}: {
  q: string;
  setQ: (q: string) => void;
  count: number;
  onClose: () => void;
}) {
  const { t } = useChatCtx();
  return (
    <div className="c-search" role="search">
      <SearchIcon />
      <input
        className="c-input"
        type="search"
        autoFocus
        value={q}
        placeholder={t.mx.searchPlaceholder}
        aria-label={t.mx.search}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onClose())}
      />
      <span role="status" className="c-count">
        {q.trim().length >= 2
          ? count
            ? fill(t.mx.searchCount, { n: count })
            : t.mx.searchNone
          : ""}
      </span>
      <button type="button" className="c-ib c-ib-s" aria-label={t.close} onClick={onClose}>
        <CloseIcon />
      </button>
    </div>
  );
}
