"use client";

import type { BookingStatus, CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, inr, time12 } from "../format";
import { VoidStamp } from "./ticket";

const TONE: Partial<Record<BookingStatus, string>> = { paid: "bg-go text-white", checked_in: "bg-ink text-paper", cancelled: "bg-exit text-white", refunded: "bg-exit-wash text-exit-ink" };

export function BookingCard(p: { bookingId: string; code: string; film: CardFilm; show: CardShow; cinema: CardCinema; seats: string[]; status: BookingStatus; totalPaise: number; refund?: { amountPaise: number; status: string } | null }) {
  const { t, locale, chat, live } = useChatCtx();
  const voided = p.status === "cancelled" || p.status === "refunded";
  return (
    <div className="relative border border-rule bg-paper">
      <div className="flex gap-3 p-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.film.posterUrl} alt="" className="h-[84px] w-[56px] shrink-0 border border-rule object-cover" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[13px] tracking-wider">{p.code}</span>
            <span className={`micro px-1.5 py-0.5 ${TONE[p.status] ?? "bg-paper-3 text-ink-2"}`}>{t.bookingStatus[p.status]}</span>
          </div>
          <p className="mt-1 truncate font-display text-[20px] leading-tight">{p.film.title}</p>
          <p className="text-[12.5px] text-ink-2">
            {dayLabel(p.show.startsAt, locale)} · {time12(p.show.startsAt)} · {p.cinema.name}
          </p>
          <p className="mt-1 font-mono text-[12px] text-ink-2">
            {p.seats.join(" · ")} · {inr(p.totalPaise)}
          </p>
        </div>
      </div>
      {p.refund ? (
        <div className="flex items-center justify-between border-t border-rule px-3.5 py-2 text-[12.5px]">
          <span className="text-ink-2">Refund {inr(p.refund.amountPaise)}</span>
          <RefundSteps status={p.refund.status} />
        </div>
      ) : null}
      {p.status === "paid" && live ? (
        <div className="flex gap-2 border-t border-rule px-3.5 py-2.5">
          <a href={`/${locale}/bookings/${p.bookingId}`} className="inline-flex h-9 items-center rounded-xs bg-ink px-3 text-[13px] font-medium text-paper hover:bg-ink-2">
            {t.viewTicket}
          </a>
          <button
            type="button"
            disabled={chat.busy}
            onClick={() => chat.send({ message: `Cancel booking ${p.code}`, display: `${t.confirmCancel}: ${p.code}`, action: { type: "quote_cancel", payload: { bookingId: p.bookingId } } })}
            className="h-9 rounded-xs border border-rule-strong px-3 text-[13px] hover:border-ink disabled:opacity-45"
          >
            {t.refundQuote}
          </button>
        </div>
      ) : null}
      {voided ? <VoidStamp label={t.bookingStatus[p.status]} sub={p.refund ? inr(p.refund.amountPaise) : undefined} /> : null}
    </div>
  );
}

function RefundSteps({ status }: { status: string }) {
  const steps = ["requested", "processing", "processed"];
  const at = status === "failed" ? -1 : steps.indexOf(status);
  return (
    <span className="flex items-center gap-1" aria-label={`Refund ${status}`}>
      {steps.map((s, i) => (
        <span key={s} className={`h-1.5 w-5 ${i <= at ? "bg-go" : status === "failed" ? "bg-exit" : "bg-paper-3"}`} />
      ))}
      <span className="micro ml-1.5 text-ink-3">{status}</span>
    </span>
  );
}
