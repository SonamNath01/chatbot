"use client";

import type { BookingStatus, CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";
import { Art, Copy } from "./primitives";
import { VoidStamp } from "./ticket";

const TONE: Partial<Record<BookingStatus, string>> = {
  paid: "ok",
  checked_in: "ok",
  pending: "hot",
  cancelled: "low",
  failed: "low",
};

export function BookingCard(p: {
  bookingId: string;
  code: string;
  film: CardFilm;
  show: CardShow;
  cinema: CardCinema;
  seats: string[];
  status: BookingStatus;
  totalPaise: number;
  refund?: { amountPaise: number; status: string } | null;
}) {
  const { t, locale, chat, live } = useChatCtx();
  const voided = p.status === "cancelled" || p.status === "refunded";
  return (
    <div className="c-card c-pay">
      <div
        className="top"
        style={
          p.refund || (p.status === "paid" && live) ? undefined : { border: 0, paddingBottom: 0 }
        }
      >
        <div className="poster">
          <Art src={p.film.posterUrl} sizes="48px" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold tracking-wide">
              <Copy value={p.code} label={fill(t.mx.copyWhat, { what: t.mx.bookingId })} />
            </span>
            <span className="c-pill" data-tone={TONE[p.status]}>
              {t.bookingStatus[p.status]}
            </span>
          </div>
          <h4 className="c-title mt-1 truncate">{p.film.title}</h4>
          <p className="c-sub">
            {dayLabel(p.show.startsAt, locale)} · {time12(p.show.startsAt)} · {p.cinema.name}
          </p>
          <p className="c-sub tabular">
            <span className="text-[var(--c-tungsten)]">{p.seats.join(", ")}</span> ·{" "}
            {inr(p.totalPaise)}
          </p>
        </div>
      </div>
      {p.refund ? (
        <div className="flex items-center justify-between gap-3 pt-3 text-[13.5px]">
          <span className="text-[var(--c-fg-2)]">Refund {inr(p.refund.amountPaise)}</span>
          <RefundSteps status={p.refund.status} />
        </div>
      ) : null}
      {p.status === "paid" && live ? (
        <div className="c-row-btns">
          <a href={`/${locale}/bookings/${p.bookingId}`} className="c-mini">
            {t.viewTicket}
          </a>
          <button
            type="button"
            className="c-ghost"
            disabled={chat.busy}
            onClick={() =>
              chat.send({
                message: `Cancel booking ${p.code}`,
                display: `${t.confirmCancel}: ${p.code}`,
                action: { type: "quote_cancel", payload: { bookingId: p.bookingId } },
              })
            }
          >
            {t.refundQuote}
          </button>
        </div>
      ) : null}
      {voided ? (
        <VoidStamp
          label={t.bookingStatus[p.status]}
          sub={p.refund ? inr(p.refund.amountPaise) : undefined}
        />
      ) : null}
    </div>
  );
}

function RefundSteps({ status }: { status: string }) {
  const steps = ["requested", "processing", "processed"];
  const at = status === "failed" ? -1 : steps.indexOf(status);
  return (
    <span className="c-steps" aria-label={`Refund ${status}`}>
      {steps.map((s, i) => (
        <i
          key={s}
          data-on={i <= at ? "" : undefined}
          data-fail={status === "failed" ? "" : undefined}
        />
      ))}
      <span className="capitalize">{status}</span>
    </span>
  );
}
