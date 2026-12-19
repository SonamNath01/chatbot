"use client";

import { motion } from "motion/react";
import type { BookingStatus, CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";
import { Perforation } from "./primitives";

export function TicketCard(p: { bookingId: string; code: string; serial: string; film: CardFilm; show: CardShow; cinema: CardCinema; seats: string[]; qrDataUrl: string; totalPaise: number; status: BookingStatus }) {
  const { t, locale, reduced, live } = useChatCtx();
  const voided = p.status === "cancelled" || p.status === "refunded";
  const tear = live && !reduced && !voided;
  return (
    <div className={`relative ${voided ? "grayscale-[0.6]" : ""}`}>
      <motion.div initial={tear ? { y: 6, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }} className="border border-rule bg-paper">
        <div className="flex items-center justify-between bg-ink px-4 py-2 text-paper">
          <span className="micro">Interval · {fill(t.admit, { count: p.seats.length })}</span>
          <span className="micro text-paper/70">{t.bookingStatus[p.status]}</span>
        </div>
        <div className="px-4 pt-3">
          <p className="font-display text-[26px] leading-none">{p.film.title}</p>
          <p className="mt-1.5 text-[12.5px] text-ink-2">
            {dayLabel(p.show.startsAt, locale)} · {time12(p.show.startsAt)} · {p.cinema.name}
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt className="micro text-ink-3">{t.screen}</dt>
              <dd className="mt-0.5 font-mono text-[13px]">{p.show.screenName}</dd>
            </div>
            <div className="col-span-2">
              <dt className="micro text-ink-3">{t.seats}</dt>
              <dd className="mt-0.5 font-mono text-[13px]">{p.seats.join(" · ")}</dd>
            </div>
          </dl>
        </div>
        <div className="mt-3 bg-paper-2">
          <Perforation />
        </div>
      </motion.div>
      <motion.div
        initial={tear ? { rotate: 0, y: 0 } : false}
        animate={tear ? { rotate: [0, 2.5, 0], y: [0, 8, 4] } : undefined}
        transition={{ delay: 0.5, duration: 0.9, ease: [0.2, 0.7, 0.1, 1] }}
        style={{ transformOrigin: "0% 0%" }}
        className="flex items-center gap-4 border border-t-0 border-rule bg-paper px-4 py-3.5"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.qrDataUrl} alt={`QR code for booking ${p.code}`} width={104} height={104} className="h-[104px] w-[104px] shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="micro text-ink-3">Booking</p>
          <p className="font-mono text-[18px] tracking-wider">{p.code}</p>
          <p className="micro mt-2 text-ink-3">{t.serial}</p>
          <p className="truncate font-mono text-[11px]">{p.serial}</p>
          <p className="mt-2 font-mono text-[13px] tabular">{inr(p.totalPaise)}</p>
        </div>
      </motion.div>
      <a href={`/${locale}/bookings/${p.bookingId}`} className="micro mt-2 inline-block text-ink-2 underline-offset-4 hover:underline">
        {t.downloadTicket} →
      </a>
      {voided ? <VoidStamp label={t.bookingStatus[p.status]} /> : null}
    </div>
  );
}

export function VoidStamp({ label, sub }: { label: string; sub?: string }) {
  const { reduced } = useChatCtx();
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { scale: 1.4, opacity: 0, rotate: -8 }}
      animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={{ type: "spring", stiffness: 420, damping: 16 }}
      className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 border-[3px] border-exit px-3 py-1.5 text-center text-exit"
      style={{ boxShadow: "0 0 0 1px rgba(200,35,27,0.15)" }}
      aria-hidden
    >
      <p className="font-mono text-[15px] font-semibold tracking-[0.2em] uppercase">{label}</p>
      {sub ? <p className="font-mono text-[11px] tracking-wider">{sub}</p> : null}
    </motion.div>
  );
}
