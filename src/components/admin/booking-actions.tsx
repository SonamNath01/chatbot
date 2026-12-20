"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import {
  cancelWithinPolicy,
  manualRefund,
  resendBookingTicket,
  settleRefund,
} from "@/app/admin/(panel)/bookings/actions";
import { rupees } from "@/lib/admin/format";
import type { BookingStatus, CancellationQuote } from "@/lib/types";
import { Btn, Checkbox, Field, Input, Panel, Textarea } from "./ui";
import { useAction } from "./use-action";

const REASON: Record<string, string> = {
  too_late: "Inside the last hour before the show: the policy allows no cancellation.",
  show_started: "The show has started.",
  already_cancelled: "Already cancelled.",
  not_paid: "Only paid bookings can be cancelled.",
};

interface Props {
  bookingId: string;
  code: string;
  status: BookingStatus;
  totalPaise: number;
  hasEmail: boolean;
  hasPhone: boolean;
  quote: CancellationQuote | null;
  refundLocked: boolean;
  canManage: boolean;
  canOverride: boolean;
  /** A failed refund to retry, or a pay-at-counter refund waiting for the cash. */
  refundTodo?: "retry" | "cash" | null;
}

export function BookingActions(p: Props) {
  const [dialog, setDialog] = useState<"cancel" | "refund" | null>(null);
  const resend = useAction();
  const live = p.status === "paid" || p.status === "checked_in";

  if (p.canManage && p.refundTodo) return <RefundTodo {...p} todo={p.refundTodo} />;
  if (!p.canManage || !live)
    return (
      <Panel title="Actions">
        <p className="text-ink-3 text-[14px]">
          {p.canManage && p.status === "pending"
            ? "Not paid yet. Resend, cancel and refund open once it's paid."
            : p.canManage
              ? "This booking is closed. Nothing left to resend, cancel or refund."
              : "Your role can read bookings but not change them."}
        </p>
      </Panel>
    );

  return (
    <Panel title="Actions" bodyClassName="p-0!">
      <form
        className="flex flex-col gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const via = (["email", "whatsapp"] as const).filter((k) => fd.get(k) === "on");
          resend.run(() => resendBookingTicket({ bookingId: p.bookingId, via }), {
            success: "Ticket sent again.",
            refresh: false,
          });
        }}
      >
        <p className="micro text-ink-3">Resend the e-ticket</p>
        <div className="flex flex-wrap gap-x-5">
          <Checkbox
            name="email"
            label="Email"
            defaultChecked={p.hasEmail}
            disabled={!p.hasEmail || !live}
          />
          <Checkbox
            name="whatsapp"
            label="WhatsApp"
            defaultChecked={p.hasPhone}
            disabled={!p.hasPhone || !live}
          />
        </div>
        <Btn
          type="submit"
          variant="primary"
          disabled={!live || resend.pending || (!p.hasEmail && !p.hasPhone)}
        >
          {resend.pending ? "Sending…" : "Resend ticket"}
        </Btn>
      </form>

      <div className="border-rule flex flex-col gap-3 border-t p-4">
        <p className="micro text-ink-3">Cancel within policy</p>
        {p.quote ? (
          p.quote.allowed ? (
            <>
              <p className="text-ink-2 text-[14px]">
                <span className="text-ink font-mono text-[22px] leading-none tabular-nums">
                  {rupees(p.quote.refundPaise)}
                </span>
                <span className="ml-2">back to the customer</span>
              </p>
              <p className="text-ink-3 text-[13px]">
                {p.quote.percent}% refund
                {p.quote.feePaise ? `, ${rupees(p.quote.feePaise)} fee` : ""},{" "}
                {Math.floor(p.quote.hoursBefore)}h before the show.
              </p>
            </>
          ) : (
            <p className="text-ink-2 text-[14px]">
              {REASON[p.quote.reason ?? ""] ?? "Not cancellable under the policy."}
            </p>
          )
        ) : (
          <p className="text-ink-3 text-[14px]">
            {live ? "Admitted bookings can only be refunded manually." : "Nothing left to cancel."}
          </p>
        )}
        <Btn variant="danger" disabled={!p.quote?.allowed} onClick={() => setDialog("cancel")}>
          Cancel booking
        </Btn>
      </div>

      {p.canOverride && (
        <div className="border-rule flex flex-col gap-3 border-t p-4">
          <p className="micro text-ink-3">Manual refund</p>
          <p className="text-ink-3 text-[13px]">
            For goodwill, a failed show or a dispute. Any amount up to what was paid, outside the
            policy. Logged with your name.
          </p>
          <Btn disabled={!live || p.refundLocked} onClick={() => setDialog("refund")}>
            Refund outside policy
          </Btn>
        </div>
      )}

      <Dialog
        open={dialog === "cancel"}
        onClose={() => setDialog(null)}
        title={`Cancel ${p.code}?`}
        description="The seats go back on sale straight away and the refund starts now. This can't be undone."
      >
        {dialog === "cancel" && p.quote && (
          <CancelForm {...p} quote={p.quote} onDone={() => setDialog(null)} />
        )}
      </Dialog>
      <Dialog
        open={dialog === "refund"}
        onClose={() => setDialog(null)}
        title={`Refund ${p.code} manually`}
        description="Cancels the booking, frees the seats and refunds the amount you set."
      >
        {dialog === "refund" && <RefundForm {...p} onDone={() => setDialog(null)} />}
      </Dialog>
    </Panel>
  );
}

function CancelForm({
  bookingId,
  quote,
  onDone,
}: Props & { quote: CancellationQuote; onDone: () => void }) {
  const { pending, run, fields } = useAction();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const reason = String(new FormData(e.currentTarget).get("reason"));
        run(() => cancelWithinPolicy({ bookingId, reason }), {
          success: `Cancelled. ${rupees(quote.refundPaise)} is on its way back.`,
          onOk: onDone,
        });
      }}
    >
      <div className="border-rule flex items-baseline justify-between border-y py-3">
        <span className="micro text-ink-3">Refund</span>
        <span className="font-mono text-[22px] tabular-nums">{rupees(quote.refundPaise)}</span>
      </div>
      <Field label="Reason" htmlFor="bc-reason" error={fields.reason}>
        <Textarea
          id="bc-reason"
          name="reason"
          required
          minLength={3}
          placeholder="Customer asked at the counter"
        />
      </Field>
      <div className="border-rule flex justify-end gap-2 border-t pt-4">
        <Btn variant="ghost" onClick={onDone}>
          Keep booking
        </Btn>
        <Btn type="submit" variant="accent" disabled={pending}>
          {pending ? "Cancelling…" : "Cancel and refund"}
        </Btn>
      </div>
    </form>
  );
}

function RefundForm({ bookingId, totalPaise, onDone }: Props & { onDone: () => void }) {
  const { pending, run, fields } = useAction();
  const max = totalPaise / 100;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const amountRupees = Number(fd.get("amount"));
        run(() => manualRefund({ bookingId, amountRupees, reason: String(fd.get("reason")) }), {
          success: `Refund of ${rupees(amountRupees * 100)} started.`,
          onOk: onDone,
        });
      }}
    >
      <Field
        label={`Amount (up to ${rupees(totalPaise)})`}
        htmlFor="br-amount"
        error={fields.amountRupees}
      >
        <div className="relative">
          <span
            aria-hidden
            className="text-ink-3 pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono"
          >
            ₹
          </span>
          <Input
            id="br-amount"
            name="amount"
            type="number"
            inputMode="decimal"
            min={1}
            max={max}
            step="0.01"
            defaultValue={max}
            required
            className="pl-7 font-mono tabular-nums"
          />
        </div>
      </Field>
      <Field label="Reason" htmlFor="br-reason" error={fields.reason}>
        <Textarea
          id="br-reason"
          name="reason"
          required
          minLength={5}
          placeholder="Projector failed mid-show; full refund approved by the manager"
        />
      </Field>
      <div className="border-rule flex justify-end gap-2 border-t pt-4">
        <Btn variant="ghost" onClick={onDone}>
          Back
        </Btn>
        <Btn type="submit" variant="accent" disabled={pending}>
          {pending ? "Refunding…" : "Refund now"}
        </Btn>
      </div>
    </form>
  );
}

function RefundTodo({ bookingId, totalPaise, todo }: Props & { todo: "retry" | "cash" }) {
  const { pending, run } = useAction();
  return (
    <Panel title="Refund">
      <div className="flex flex-col gap-3">
        <p className="text-ink-2 text-[14px]">
          {todo === "retry"
            ? "The refund didn't go through. It's retried automatically three times; you can try again now."
            : `Hand the cash back at the counter (up to ${rupees(totalPaise)}), then mark it here.`}
        </p>
        <Btn
          variant="primary"
          disabled={pending}
          onClick={() =>
            run(() => settleRefund({ bookingId, action: todo }), {
              success: todo === "retry" ? "Refund sent." : "Marked as handed back.",
            })
          }
        >
          {pending
            ? todo === "retry"
              ? "Retrying…"
              : "Saving…"
            : todo === "retry"
              ? "Retry refund"
              : "Cash handed back"}
        </Btn>
      </div>
    </Panel>
  );
}
