"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { rupees } from "@/lib/admin/format";
import { Btn, Panel } from "./ui";

/** Reserve-now bookings: the box office takes cash or card at the counter, then marks it paid here. */
export function CounterSettle({
  bookingId,
  totalPaise,
}: {
  bookingId: string;
  totalPaise: number;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [error, setError] = useState("");
  return (
    <Panel title="Pay at counter">
      <p className="text-ink-2 text-[14px]">
        Reserved online, not paid yet. Take{" "}
        <span className="text-ink font-mono">{rupees(totalPaise)}</span> at the counter, then mark
        it paid to issue the ticket.
      </p>
      <Btn
        variant="primary"
        className="mt-4 w-full"
        disabled={state === "busy"}
        onClick={async () => {
          if (!confirm(`Mark ${rupees(totalPaise)} as paid at the counter?`)) return;
          setState("busy");
          const res = await fetch("/api/payments/counter/settle", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ bookingId }),
          }).catch(() => null);
          if (res?.ok) {
            setState("idle");
            router.refresh();
            return;
          }
          const body = (await res?.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          setError(body?.error?.message ?? "Couldn't reach the server. Try again.");
          setState("error");
        }}
      >
        {state === "busy" ? "Marking paid…" : "Mark paid at counter"}
      </Btn>
      {state === "error" && (
        <p role="alert" className="text-exit-ink mt-3 text-[13.5px]">
          {error}
        </p>
      )}
    </Panel>
  );
}
