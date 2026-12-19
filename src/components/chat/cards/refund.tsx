"use client";

import { motion } from "motion/react";
import { useState } from "react";
import type { CancellationQuote } from "@/lib/types";
import { useChatCtx } from "../context";
import { fill, inr } from "../format";
import { Btn, Row } from "./primitives";

export function RefundQuoteCard({
  bookingId,
  code,
  quote,
}: {
  bookingId: string;
  code: string;
  quote: CancellationQuote;
}) {
  const { t, chat, live, reduced } = useChatCtx();
  const [chosen, setChosen] = useState<"cancel" | "keep" | null>(null);
  return (
    <div className="c-card">
      <div className="c-card-h">
        <b>{t.refundQuote}</b>
        <span className="tabular">{code}</span>
      </div>
      {quote.allowed ? (
        <>
          <p className="c-sub">{t.refundYouGet}</p>
          <p className="c-big">{inr(quote.refundPaise)}</p>
          <div className="c-meter" aria-hidden>
            <motion.i
              initial={reduced ? false : { scaleX: 0 }}
              animate={{ scaleX: quote.percent / 100 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
            />
          </div>
          <p className="mt-2 text-[13px] font-semibold text-[var(--c-sage)]">
            {fill(t.refundPercent, { percent: quote.percent })}
          </p>
          <div className="c-lines mt-2 border-t border-[var(--c-line)]">
            <Row k={t.refundPaid} v={inr(quote.paidPaise)} />
            {quote.feePaise ? <Row k={t.refundFee} v={`− ${inr(quote.feePaise)}`} /> : null}
          </div>
        </>
      ) : (
        <p className="c-title">{t.refundNotAllowed}</p>
      )}
      <p className="c-policy">{quote.policyText}</p>
      {quote.allowed && live ? (
        <div className="c-row-btns">
          <Btn
            variant="danger"
            className="flex-1"
            disabled={chat.busy || !!chosen}
            onClick={() => {
              setChosen("cancel");
              chat.send({
                message: `Yes, cancel ${code}`,
                display: t.confirmCancel,
                action: { type: "confirm_cancel", payload: { bookingId } },
              });
            }}
          >
            {t.confirmCancel} · {inr(quote.refundPaise)}
          </Btn>
          <Btn
            variant="ghost"
            disabled={chat.busy || !!chosen}
            onClick={() => {
              setChosen("keep");
              chat.send({
                message: `Keep ${code}`,
                display: t.keepBooking,
                action: { type: "decline", payload: { bookingId, of: "cancel" } },
              });
            }}
          >
            {t.keepBooking}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}
