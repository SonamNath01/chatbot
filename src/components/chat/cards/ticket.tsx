"use client";

import { motion } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import type { BookingStatus, CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";
import { ArrowIcon } from "../icons";
import { Art, Copy } from "./primitives";

export function TicketCard(p: {
  bookingId: string;
  code: string;
  serial: string;
  film: CardFilm;
  show: CardShow;
  cinema: CardCinema;
  seats: string[];
  qrDataUrl: string;
  totalPaise: number;
  status: BookingStatus;
}) {
  const { t, locale, reduced, live } = useChatCtx();
  const voided = p.status === "cancelled" || p.status === "refunded";
  const tear = live && !reduced && !voided;
  const paper = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!tear) return;
    queueMicrotask(() => {
      const el = paper.current;
      const top = el?.closest(".c-talk")?.getBoundingClientRect().top;
      if (!el || top === undefined) return;
      el.animate(
        [
          {
            translate: `0 ${top - el.getBoundingClientRect().top}px`,
            clipPath: "inset(0 0 calc(100% - 72px) 0)",
          },
          { translate: "0 0", clipPath: "inset(0 0 0 0)" },
        ],
        { duration: 1000, easing: "cubic-bezier(0.5, 0, 0.15, 1)" },
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={paper} className="c-ticket" data-void={voided ? "" : undefined}>
      <div className="face">
        <div className="hero">
          <Art src={p.film.backdropUrl ?? p.film.posterUrl} sizes="480px" />
        </div>
        <div className="head">
          <span className="c-pill" data-tone={voided ? undefined : "ok"}>
            {fill(t.admit, { count: p.seats.length })} · {t.bookingStatus[p.status]}
          </span>
          <h4>{p.film.title}</h4>
          <p className="c-sub">
            {dayLabel(p.show.startsAt, locale)}, {time12(p.show.startsAt)} · {p.cinema.name}
          </p>
        </div>
        <dl>
          <div>
            <dt>{t.screen}</dt>
            <dd>{p.show.screenName}</dd>
          </div>
          <div className="min-w-0">
            <dt>{t.seats}</dt>
            <dd>{p.seats.join(", ")}</dd>
          </div>
        </dl>
      </div>
      <motion.div
        initial={tear ? { rotate: 0, y: 0 } : false}
        animate={tear ? { rotate: [0, 2, 0], y: [0, 8, 3] } : undefined}
        transition={{ delay: 0.8, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformOrigin: "0% 0%" }}
        className="stub"
      >
        <div className="c-qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.qrDataUrl} alt={`QR code for booking ${p.code}`} width={96} height={96} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="c-code">
            <Copy value={p.code} label={fill(t.mx.copyWhat, { what: t.mx.bookingId })} />
          </p>
          <p className="c-sub">
            {t.serial} {p.serial}
          </p>
          <p className="mt-2 text-[17px] font-[680] tabular-nums">{inr(p.totalPaise)}</p>
        </div>
      </motion.div>
      <a href={`/${locale}/bookings/${p.bookingId}`} className="c-link">
        {t.downloadTicket}
        <ArrowIcon />
      </a>
      {voided ? <VoidStamp label={t.bookingStatus[p.status]} /> : null}
    </div>
  );
}

export function VoidStamp({ label, sub }: { label: string; sub?: string }) {
  const { reduced } = useChatCtx();
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { scale: 1.4, opacity: 0, rotate: -6 }}
      animate={{ scale: 1, opacity: 1, rotate: -6 }}
      transition={{ type: "spring", stiffness: 420, damping: 16 }}
      className="c-void"
      aria-hidden
    >
      <b>{label}</b>
      {sub ? <small>{sub}</small> : null}
    </motion.div>
  );
}
