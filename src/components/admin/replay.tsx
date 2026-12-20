"use client";
import { useEffect, useRef, useState } from "react";
import type { Replay as ReplayData } from "@/lib/admin/conversations";
import { LANG_LABEL, rupees } from "@/lib/admin/format";
import { fmtIST } from "@/lib/time";
import { Badge, Btn, Kbd, Panel, cx } from "./ui";

const WHO: Record<string, string> = {
  user: "Customer",
  assistant: "Maxi",
  staff: "Staff",
  system: "System",
  tool: "Tool result",
};

export function Replay({ data }: { data: ReplayData }) {
  const total = data.steps.length;
  const [at, setAt] = useState(Math.min(total - 1, 0));
  const [playing, setPlaying] = useState(false);
  const current = useRef<HTMLLIElement>(null);
  const step = data.steps[at];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight" || e.key === "j") setAt((i) => Math.min(total - 1, i + 1));
      if (e.key === "ArrowLeft" || e.key === "k") setAt((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (at >= total - 1) setPlaying(false);
      else setAt(at + 1);
    }, 1100);
    return () => clearTimeout(t);
  }, [playing, at, total]);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [at]);

  if (!total)
    return <p className="text-ink-2 mt-8 text-[15px]">This conversation has no messages.</p>;

  const c = data.conversation;
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-label="Transcript" className="flex min-w-0 flex-col gap-4">
        <div className="bg-paper-2 rounded-card sticky top-14 z-10 flex flex-wrap items-center gap-3 p-3 lg:top-0">
          <Btn
            size="sm"
            onClick={() => setAt((i) => Math.max(0, i - 1))}
            disabled={at === 0}
            aria-label="Previous step"
          >
            Back
          </Btn>
          <Btn
            size="sm"
            variant="primary"
            onClick={() => (at >= total - 1 ? setAt(0) : setPlaying((p) => !p))}
          >
            {playing ? "Pause" : at >= total - 1 ? "Start again" : "Play"}
          </Btn>
          <Btn
            size="sm"
            onClick={() => setAt((i) => Math.min(total - 1, i + 1))}
            disabled={at >= total - 1}
            aria-label="Next step"
          >
            Next
          </Btn>
          <input
            type="range"
            min={0}
            max={total - 1}
            value={at}
            onChange={(e) => {
              setPlaying(false);
              setAt(Number(e.target.value));
            }}
            aria-label="Step"
            className="accent-amber min-w-32 flex-1"
          />
          <span className="text-ink-2 font-mono text-[13px] tabular-nums" aria-live="polite">
            {at + 1} / {total}
          </span>
          <span className="text-ink-3 hidden text-[12px] md:inline">
            <Kbd>←</Kbd> <Kbd>→</Kbd>
          </span>
        </div>
        <ol className="flex flex-col gap-3">
          {data.steps.slice(0, at + 1).map((s, i) => (
            <li
              key={s.id}
              ref={i === at ? current : undefined}
              onClick={() => setAt(i)}
              className={cx(
                "flex max-w-[88%] cursor-pointer flex-col gap-1 transition-opacity duration-300 motion-reduce:transition-none",
                s.role === "user" ? "self-start" : "items-end self-end",
                i === at ? "opacity-100" : "opacity-60 hover:opacity-90",
              )}
            >
              <span className="micro text-ink-3">
                {s.role === "staff" ? (s.staffName ?? "Staff") : WHO[s.role]} ·{" "}
                {fmtIST(s.createdAt, "HH:mm:ss")}
                {s.viaVoice ? " · Voice" : ""}
              </span>
              {s.content && (
                <p
                  className={cx(
                    "rounded-card px-3.5 py-2.5 text-[14px] leading-relaxed break-words whitespace-pre-wrap",
                    s.role === "user"
                      ? "bg-paper-3"
                      : s.role === "staff"
                        ? "bg-ink text-paper"
                        : "bg-paper-2 text-ink-2",
                    i === at && "ring-amber/60 ring-1",
                    s.failed && "ring-exit ring-1",
                  )}
                >
                  {s.content}
                </p>
              )}
              {s.tools.length > 0 && (
                <span className="flex flex-wrap justify-end gap-1">
                  {s.tools.map((t, j) => (
                    <Badge key={j} tone={t.ok ? "neutral" : "exit"}>
                      {t.name}
                    </Badge>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
        <Panel title={`Step ${at + 1}`} meta={WHO[step.role]}>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px]">
            <dt className="text-ink-3">Time</dt>
            <dd className="font-mono tabular-nums">{fmtIST(step.createdAt, "d MMM, HH:mm:ss")}</dd>
            {step.intent && (
              <>
                <dt className="text-ink-3">Intent</dt>
                <dd>{step.intent.replace(/_/g, " ")}</dd>
              </>
            )}
            {step.tokens > 0 && (
              <>
                <dt className="text-ink-3">Tokens</dt>
                <dd className="font-mono tabular-nums">{step.tokens.toLocaleString("en-IN")}</dd>
              </>
            )}
            {step.cards.length > 0 && (
              <>
                <dt className="text-ink-3">Cards</dt>
                <dd>{step.cards.map((k) => k.replace(/_/g, " ")).join(", ")}</dd>
              </>
            )}
            {step.failed && (
              <>
                <dt className="text-ink-3">Outcome</dt>
                <dd className="text-exit-ink">Didn&apos;t answer</dd>
              </>
            )}
          </dl>
          <h3 className="micro text-ink-2 mt-5 mb-2">Tools used</h3>
          {step.tools.length === 0 ? (
            <p className="text-ink-3 text-[13px]">None at this step.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {step.tools.map((t, i) => (
                <li key={i} className="bg-paper-2 rounded-xs p-3">
                  <div className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="font-medium">{t.name}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                        {t.ms} ms
                      </span>
                      <Badge tone={t.ok ? "go" : "exit"}>{t.ok ? "OK" : "Failed"}</Badge>
                    </span>
                  </div>
                  <pre className="text-ink-2 mt-2 overflow-x-auto font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
                    {JSON.stringify(t.args, null, 1)}
                  </pre>
                  {t.error && <p className="text-exit-ink mt-1 text-[12.5px]">{t.error}</p>}
                  {t.result !== undefined && (
                    <pre className="text-ink-3 mt-2 overflow-x-auto font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
                      {"→ "}
                      {JSON.stringify(t.result, null, 1)}
                    </pre>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Chat">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px]">
            <dt className="text-ink-3">Channel</dt>
            <dd>{c.channel === "whatsapp" ? "WhatsApp" : "Website"}</dd>
            <dt className="text-ink-3">Language</dt>
            <dd>{LANG_LABEL[c.language] ?? c.language}</dd>
            <dt className="text-ink-3">Started</dt>
            <dd className="font-mono tabular-nums">{fmtIST(c.createdAt, "d MMM yyyy, HH:mm")}</dd>
            <dt className="text-ink-3">AI tokens</dt>
            <dd className="font-mono tabular-nums">{c.tokens.toLocaleString("en-IN")}</dd>
            {data.handoffs.map((h, i) => (
              <div key={i} className="contents">
                <dt className="text-ink-3">Hand-off</dt>
                <dd>
                  {h.trigger.replace(/_/g, " ")} · {h.status}
                </dd>
              </div>
            ))}
            {data.bookings.map((b) => (
              <div key={b.code} className="contents">
                <dt className="text-ink-3">Booking</dt>
                <dd className="font-mono">
                  {b.code} · {b.status} · {rupees(b.totalPaise)}
                </dd>
              </div>
            ))}
          </dl>
          {c.summary && <p className="text-ink-2 mt-4 text-[13px]">{c.summary}</p>}
        </Panel>
      </aside>
    </div>
  );
}
