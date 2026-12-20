"use client";
import { useState } from "react";
import { updatePrivacyRequest } from "@/app/admin/(panel)/complaints/actions";
import { Badge, Btn, Field, Select, Textarea, type Tone } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";

type Status = "open" | "in_progress" | "done" | "rejected";
const STATUS: Record<Status, { label: string; tone: Tone }> = {
  open: { label: "New", tone: "caution" },
  in_progress: { label: "In progress", tone: "neutral" },
  done: { label: "Done", tone: "go" },
  rejected: { label: "Declined", tone: "exit" },
};

export function RightsRequestRow({
  request: r,
}: {
  request: {
    id: string;
    ref: string;
    kind: string;
    details: string;
    phone: string;
    status: Status;
    response: string;
    created: string;
    due: string;
    late: boolean;
    handledBy: string | null;
  };
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>(r.status);
  const [response, setResponse] = useState(r.response);
  const { run, pending, fields } = useAction();
  return (
    <li className="border-rule border-t first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="hover:bg-paper-2 grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors md:grid-cols-[140px_1fr_140px_auto]"
      >
        <span className="font-mono text-[13.5px] font-medium">{r.ref}</span>
        <span className="order-3 col-span-2 text-[14px] md:order-none md:col-span-1">
          {r.kind} <span className="text-ink-3">· {r.phone}</span>
        </span>
        <span
          className={
            r.late
              ? "text-exit-ink order-4 font-mono text-[12.5px] md:order-none"
              : "text-ink-3 order-4 font-mono text-[12.5px] md:order-none"
          }
        >
          Due {r.due}
        </span>
        <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
      </button>
      {open && (
        <form
          className="bg-paper-2 flex flex-col gap-3 px-4 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updatePrivacyRequest(r.id, { status, response }), {
              success:
                status === "done" || status === "rejected"
                  ? "Saved. The customer has been told."
                  : "Saved.",
            });
          }}
        >
          <p className="text-ink-3 text-[13px]">
            Received {r.created}
            {r.handledBy ? ` · last handled by ${r.handledBy}` : ""}
          </p>
          <p className="text-[14.5px] whitespace-pre-wrap">{r.details || "No details given."}</p>
          <div className="grid gap-3 md:grid-cols-[200px_1fr]">
            <Field htmlFor={`${r.id}-status`} label="Status">
              <Select
                id={`${r.id}-status`}
                value={status}
                onChange={(e) => setStatus(e.target.value as Status)}
              >
                {Object.entries(STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              htmlFor={`${r.id}-response`}
              label="Response to the customer"
              error={fields.response}
            >
              <Textarea
                id={`${r.id}-response`}
                rows={2}
                value={response}
                maxLength={2000}
                onChange={(e) => setResponse(e.target.value)}
              />
            </Field>
          </div>
          <Btn type="submit" variant="primary" className="self-start" disabled={pending}>
            Save
          </Btn>
        </form>
      )}
    </li>
  );
}
