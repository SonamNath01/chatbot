"use client";
import { useState } from "react";
import {
  acknowledgeComplaint,
  approveComplaintResolution,
  noteOnComplaint,
  proposeComplaintResolution,
  replyToComplaint,
} from "@/app/admin/(panel)/complaints/actions";
import { Btn, Field, Input, Panel, Select, Textarea } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";

const KINDS = {
  apology: "Apology",
  rebooking: "Rebooking",
  coupon: "Goodwill coupon",
  refund: "Refund",
} as const;

export function ComplaintActions({
  id,
  acknowledged,
  resolved,
  hasBooking,
  proposal,
  canApprove,
  customerLanguage,
  anonymous,
}: {
  id: string;
  acknowledged: boolean;
  resolved: boolean;
  hasBooking: boolean;
  proposal: keyof typeof KINDS | null;
  canApprove: boolean;
  customerLanguage: string;
  anonymous: boolean;
}) {
  const { run, pending, fields } = useAction();
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<keyof typeof KINDS>("apology");
  const [amount, setAmount] = useState("");
  const [why, setWhy] = useState("");
  const money = kind === "refund" || kind === "coupon";

  return (
    <>
      {!resolved && (
        <Panel
          title="Reply to the customer"
          meta={anonymous ? "Anonymous: no reply possible" : `Sent in ${customerLanguage}`}
        >
          <div className="flex flex-col gap-3">
            {!acknowledged && (
              <Btn
                variant="primary"
                disabled={pending}
                onClick={() =>
                  run(() => acknowledgeComplaint(id), {
                    success: "Acknowledged. The customer has been told.",
                  })
                }
              >
                Acknowledge
              </Btn>
            )}
            {!anonymous && (
              <>
                <Field
                  htmlFor="cc-reply"
                  label="Message"
                  error={fields[""]}
                  hint="Write in any language. The customer gets it in theirs."
                >
                  <Textarea
                    id="cc-reply"
                    rows={4}
                    value={message}
                    maxLength={4000}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </Field>
                <Btn
                  disabled={pending || message.trim().length < 2}
                  onClick={() =>
                    run(() => replyToComplaint(id, message), {
                      success: "Reply sent.",
                      onOk: () => setMessage(""),
                    })
                  }
                >
                  Send reply
                </Btn>
              </>
            )}
          </div>
        </Panel>
      )}

      {!resolved && (
        <Panel title="Resolution" meta={canApprove ? undefined : "A manager approves"}>
          {proposal && canApprove ? (
            <div className="flex flex-col gap-3">
              <p className="text-ink-2 text-[14px]">
                {KINDS[proposal]} is waiting for approval. Approving carries it out and tells the
                customer.
              </p>
              <Btn
                variant="primary"
                disabled={pending}
                onClick={() =>
                  run(() => approveComplaintResolution(id), { success: "Approved and resolved." })
                }
              >
                Approve {KINDS[proposal].toLowerCase()}
              </Btn>
            </div>
          ) : null}
          <div
            className={
              proposal && canApprove
                ? "border-rule mt-4 flex flex-col gap-3 border-t pt-4"
                : "flex flex-col gap-3"
            }
          >
            <Field htmlFor="cc-kind" label={proposal ? "Propose something else" : "Propose"}>
              <Select
                id="cc-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}
              >
                {Object.entries(KINDS)
                  .filter(([k]) => k !== "refund" || hasBooking)
                  .map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
              </Select>
            </Field>
            {money && (
              <Field htmlFor="cc-amount" label="Amount (₹)" error={fields.amountRupees}>
                <Input
                  id="cc-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                />
              </Field>
            )}
            <Field htmlFor="cc-note-customer" label="Note for the customer" error={fields.note}>
              <Textarea
                id="cc-note-customer"
                rows={2}
                value={why}
                maxLength={1000}
                onChange={(e) => setWhy(e.target.value)}
              />
            </Field>
            <Btn
              disabled={pending}
              onClick={() =>
                run(
                  () =>
                    proposeComplaintResolution(id, {
                      kind,
                      note: why,
                      amountRupees: money ? Number(amount) || 0 : undefined,
                    }),
                  {
                    success: canApprove
                      ? "Proposed. Approve it to carry it out."
                      : "Proposed. A manager will approve it.",
                  },
                )
              }
            >
              Propose
            </Btn>
          </div>
        </Panel>
      )}

      <Panel title="Internal note" meta="Staff only">
        <div className="flex flex-col gap-3">
          <Textarea
            rows={2}
            aria-label="Internal note"
            value={note}
            maxLength={4000}
            onChange={(e) => setNote(e.target.value)}
          />
          <Btn
            variant="ghost"
            disabled={pending || note.trim().length < 2}
            onClick={() =>
              run(() => noteOnComplaint(id, note), {
                success: "Note added.",
                onOk: () => setNote(""),
              })
            }
          >
            Add note
          </Btn>
        </div>
      </Panel>
    </>
  );
}
