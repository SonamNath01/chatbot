"use client";

import { useState, useTransition } from "react";
import { Btn, Textarea } from "@/components/admin/ui";
import { resolveReport } from "./actions";

export function ReportReply({ id }: { id: string }) {
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const go = (close: boolean) =>
    start(async () => {
      const r = await resolveReport({ id, reply: close ? "" : reply, close });
      setError(r.ok ? null : r.error);
    });
  return (
    <div className="mt-4 grid gap-2">
      <Textarea
        aria-label="Reply to the customer"
        placeholder="Correct the answer for the customer…"
        rows={2}
        maxLength={1000}
        value={reply}
        onChange={(e) => setReply(e.target.value)}
      />
      <div className="flex gap-2">
        <Btn
          variant="primary"
          size="sm"
          disabled={pending || !reply.trim()}
          onClick={() => go(false)}
        >
          Send reply
        </Btn>
        <Btn size="sm" disabled={pending} onClick={() => go(true)}>
          Close without reply
        </Btn>
      </div>
      {error ? (
        <p role="alert" className="text-coral text-[13.5px]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
