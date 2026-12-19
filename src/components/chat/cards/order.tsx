"use client";

import { useEffect, useState } from "react";
import type { CardCinema, CardFilm, CardShow, PriceBreakdown } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, mmss, time12 } from "../format";
import { Perforation, Row } from "./primitives";

export function useCountdown(iso: string | null) {
  const [left, setLeft] = useState(() => (iso ? new Date(iso).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!iso) return;
    const id = setInterval(() => setLeft(new Date(iso).getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, [iso]);
  return left;
}

/** Reel timer: one rotation per minute, turns caution under 2 min and exit under 30 s. */
export function ReelTimer({ iso }: { iso: string }) {
  const { t, reduced } = useChatCtx();
  const left = useCountdown(iso);
  const tone = left <= 30_000 ? "text-exit" : left <= 120_000 ? "text-caution" : "text-ink-2";
  const deg = ((60_000 - (left % 60_000)) / 60_000) * 360;
  return (
    <span className={`inline-flex items-center gap-1.5 ${tone}`} role="timer" aria-label={left > 0 ? fill(t.holdEndsIn, { time: mmss(left) }) : t.holdExpired}>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden style={{ transform: reduced ? undefined : `rotate(${deg}deg)`, transition: "transform 1s linear" }}>
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle key={a} cx={12 + 5.4 * Math.cos((a * Math.PI) / 180)} cy={12 + 5.4 * Math.sin((a * Math.PI) / 180)} r="1.7" fill="currentColor" />
        ))}
      </svg>
      <span className="font-mono text-[12px] tabular">{left > 0 ? mmss(left) : t.holdExpired}</span>
    </span>
  );
}

export function OrderSummaryCard(p: { film: CardFilm; show: CardShow; cinema: CardCinema; seats: string[]; breakdown: PriceBreakdown; holdExpiresAt: string | null }) {
  const { t, locale } = useChatCtx();
  const b = p.breakdown;
  return (
    <div className="border border-rule bg-paper">
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
        <div className="min-w-0">
          <p className="micro text-ink-3">{t.orderSummary}</p>
          <p className="mt-1 truncate font-display text-[22px] leading-tight">{p.film.title}</p>
          <p className="mt-0.5 text-[12.5px] text-ink-2">
            {dayLabel(p.show.startsAt, locale)}, {time12(p.show.startsAt)} · {p.cinema.name} · {p.show.screenName}
          </p>
        </div>
        {p.holdExpiresAt ? <ReelTimer iso={p.holdExpiresAt} /> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5 px-4">
        {p.seats.map((s) => (
          <span key={s} className="border border-ink px-1.5 py-0.5 font-mono text-[12px]">
            {s}
          </span>
        ))}
      </div>
      <div className="mt-2 bg-paper-2 px-0">
        <Perforation />
      </div>
      <div className="space-y-1 px-4 pb-3.5">
        <Row k={`${t.tickets} × ${b.seats.length}`} v={inr(b.ticketsPaise)} />
        {b.fnb.map((l) => (
          <Row key={l.label} k={`${l.label} × ${l.qty}`} v={inr(l.totalPaise)} />
        ))}
        {b.discountPaise ? <Row k={`${t.discount}${b.offer ? ` · ${b.offer.code}` : ""}`} v={`− ${inr(b.discountPaise)}`} /> : null}
        <Row k={t.convenience} v={inr(b.convenienceFeePaise)} />
        <Row k={t.gst} v={inr(b.convenienceGstPaise)} />
        <div className="border-t border-rule" />
        <Row strong k={t.total} v={inr(b.totalPaise)} />
      </div>
    </div>
  );
}
