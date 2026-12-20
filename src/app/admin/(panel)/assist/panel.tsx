"use client";
import { useEffect, useState } from "react";
import { Btn } from "@/components/admin/ui";
import type { Assist } from "@/lib/ai/assist";
import { getAssist } from "./actions";

/** Inbox side panel: what the chat is about and replies the agent can drop into the composer. */
export function AssistPanel({ id, onUse }: { id: string; onUse: (text: string) => void }) {
  const [a, setA] = useState<Assist | null>(null);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    getAssist(id).then(
      (r) => live && (r.ok && r.data ? (setA(r.data), setError(false)) : setError(true)),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, [id, tick]);
  return (
    <section aria-label="Assist" aria-busy={!a && !error}>
      <div className="mb-2 flex items-center justify-between">
        <h4 className="micro text-ink-2">Assist</h4>
        <Btn
          size="sm"
          variant="ghost"
          onClick={() => {
            setA(null);
            setTick((t) => t + 1);
          }}
        >
          Refresh
        </Btn>
      </div>
      {error ? (
        <p className="text-ink-3">Couldn&apos;t load suggestions.</p>
      ) : !a ? (
        <div className="flex flex-col gap-2">
          {[0, 1].map((i) => (
            <span
              key={i}
              className="bg-paper-2 h-10 animate-pulse rounded-xs motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {a.summary ? <p className="text-ink-2">{a.summary}</p> : null}
          <ul className="flex flex-col gap-2">
            {a.suggestions.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => onUse(s)}
                  className="bg-paper-2 hover:bg-paper-3 w-full rounded-xs px-3 py-2 text-left transition-colors"
                  aria-label={`Use reply: ${s}`}
                >
                  {s}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-ink-3 text-[12px]">
            {a.source === "ai" ? "Drafted by AI. Check before sending." : "Standard replies."}
          </p>
        </div>
      )}
    </section>
  );
}
