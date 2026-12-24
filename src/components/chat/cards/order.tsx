"use client";

import { useEffect, useState } from "react";
import { SeatGlyph } from "@/components/ui/seat-glyph";
import type { CardCinema, CardFilm, CardShow, PriceBreakdown } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, mmss, time12 } from "../format";
import { Art, Row } from "./primitives";
import { ShareLink } from "./share";

export function useCountdown(iso: string | null) {
  const [left, setLeft] = useState(() => (iso ? new Date(iso).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!iso) return;
    const id = setInterval(() => setLeft(new Date(iso).getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, [iso]);
  return left;
}

export function HoldTimer({ iso }: { iso: string }) {
  const { t } = useChatCtx();
  const left = useCountdown(iso);
  const label = left > 0 ? fill(t.holdEndsIn, { time: mmss(left) }) : t.holdExpired;
  const [before, after = ""] = t.holdEndsIn.split("{time}");
  return (
    <p
      className="c-hold"
      data-tone={left <= 30_000 ? "low" : left <= 120_000 ? "hot" : undefined}
      role="timer"
      aria-label={label}
    >
      {left > 0 ? (
        <span aria-hidden>
          {before}
          <b>{mmss(left)}</b>
          {after}
        </span>
      ) : (
        <b aria-hidden>{t.holdExpired}</b>
      )}
    </p>
  );
}

export function OrderSummaryCard(p: {
  film: CardFilm;
  show: CardShow;
  cinema: CardCinema;
  seats: string[];
  breakdown: PriceBreakdown;
  holdExpiresAt: string | null;
}) {
  const { t, locale, live } = useChatCtx();
  const b = p.breakdown;
  const [plan, setPlan] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setSharing(true);
    const res = await fetch("/api/chat/plans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ showId: p.show.id }),
    }).catch(() => null);
    setSharing(false);
    if (res?.ok) {
      const { id } = (await res.json()) as { id: string };
      setPlan(`${location.origin}/${locale}/plan/${id}`);
    }
  };
  return (
    <div className="c-card c-pay c-order">
      <div className="face">
        <div className="top">
          <div className="poster">
            <Art src={p.film.backdropUrl ?? p.film.posterUrl} sizes="120px" />
          </div>
          <div className="min-w-0">
            <p className="sr-only">{t.orderSummary}</p>
            <h4 className="c-title">{p.film.title}</h4>
            <p className="c-sub">
              {dayLabel(p.show.startsAt, locale)}, {time12(p.show.startsAt)}
              <br />
              {p.cinema.name} · {p.show.screenName}
            </p>
          </div>
        </div>
        <div className="c-seatchips" aria-label={t.seats}>
          {p.seats.map((s) => (
            <span key={s}>
              <SeatGlyph lit />
              {s}
            </span>
          ))}
        </div>
        <div className="c-lines">
          <Row k={`${b.seats.length} × ${t.tickets}`} v={inr(b.ticketsPaise)} />
          {b.fnb.map((l) => (
            <Row key={l.label} k={`${l.label} × ${l.qty}`} v={inr(l.totalPaise)} />
          ))}
          {b.discountPaise ? (
            <Row
              k={`${t.discount}${b.offer ? ` · ${b.offer.code}` : ""}`}
              v={`− ${inr(b.discountPaise)}`}
            />
          ) : null}
          <Row k={t.convenience} v={inr(b.convenienceFeePaise)} />
          <Row k={t.gst} v={inr(b.convenienceGstPaise)} />
        </div>
      </div>
      <div className="stub">
        <div className="c-total">
          <span>{t.total}</span>
          <b>{inr(b.totalPaise)}</b>
        </div>
        {p.holdExpiresAt ? <HoldTimer iso={p.holdExpiresAt} /> : null}
        <p className="c-promise">{t.mx.pricePromise}</p>
        {live && p.holdExpiresAt ? (
          plan ? (
            <ShareLink url={plan} text={fill(t.mx.planWa, { film: p.film.title, url: plan })} />
          ) : (
            <button type="button" className="c-link" disabled={sharing} onClick={share}>
              {t.mx.planShare}
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}
