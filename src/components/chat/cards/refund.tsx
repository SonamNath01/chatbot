"use client";

import { useState } from "react";
import type { CancellationQuote } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill, inr } from "../format";
import { Btn, Row } from "./primitives";

export function RefundQuoteCard({ bookingId, code, quote }: { bookingId: string; code: string; quote: CancellationQuote }) {
  const { t, chat, live } = useChatCtx();
  const [chosen, setChosen] = useState<"cancel" | "keep" | null>(null);
  return (
    <div className="border border-rule bg-paper">
      <div className="micro flex justify-between border-b border-rule px-4 py-2 text-ink-3">
        <span>{t.refundQuote}</span>
        <span className="font-mono">{code}</span>
      </div>
      <div className="px-4 py-3.5">
        {quote.allowed ? (
          <>
            <p className="micro text-ink-3">{t.refundYouGet}</p>
            <p className="mt-1 font-display text-[40px] leading-none tabular">{inr(quote.refundPaise)}</p>
            <p className="micro mt-1.5 text-go">{fill(t.refundPercent, { percent: quote.percent })}</p>
            <div className="mt-3 space-y-1 border-t border-rule pt-2.5">
              <Row k={t.refundPaid} v={inr(quote.paidPaise)} />
              {quote.feePaise ? <Row k={t.refundFee} v={`− ${inr(quote.feePaise)}`} /> : null}
            </div>
          </>
        ) : (
          <p className="font-display text-[24px] leading-tight">{t.refundNotAllowed}</p>
        )}
        <p className="mt-3 text-[12px] leading-snug text-ink-3">{quote.policyText}</p>
        {quote.allowed && live ? (
          <div className="mt-3.5 flex gap-2">
            <Btn
              variant="accent"
              className="flex-1"
              disabled={chat.busy || !!chosen}
              onClick={() => {
                setChosen("cancel");
                chat.send({ message: `Yes, cancel ${code}`, display: t.confirmCancel, action: { type: "confirm_cancel", payload: { bookingId } } });
              }}
            >
              {t.confirmCancel} · {inr(quote.refundPaise)}
            </Btn>
            <Btn
              variant="line"
              disabled={chat.busy || !!chosen}
              onClick={() => {
                setChosen("keep");
                chat.send({ message: `Keep ${code}`, display: t.keepBooking, action: { type: "decline", payload: { bookingId, of: "cancel" } } });
              }}
            >
              {t.keepBooking}
            </Btn>
          </div>
        ) : null}
      </div>
    </div>
  );
}
