"use client";
import { motion } from "motion/react";
import Image from "next/image";
import type { BookingStatus } from "@/lib/types";
import { inr } from "@/components/booking/format";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import "./ticket.css";

export interface TicketLabels {
  admit: string;
  screen: string;
  seats: string;
  date: string;
  time: string;
  total: string;
  booking: string;
  format: string;
  cancelled: string;
  refund: string;
  admitted: string;
  showAtEntry: string;
  pending: string;
}

export const TICKET_LABELS: TicketLabels = {
  admit: "Admit",
  screen: "Screen",
  seats: "Seats",
  date: "Date",
  time: "Time",
  total: "Paid",
  booking: "Booking",
  format: "Format",
  cancelled: "Cancelled",
  refund: "Refund",
  admitted: "Admitted",
  showAtEntry: "Show this at the door",
  pending: "Awaiting payment",
};

export interface TicketStubProps {
  title: string;
  cinema: string;
  screen: string;
  startsAt: string;
  format: string;
  language: string;
  seats: string[];
  code: string;
  serial: string;
  totalPaise: number;
  qrDataUrl?: string | null;
  image?: string | null;
  status: BookingStatus;
  refundPaise?: number | null;
  torn?: boolean;
  locale?: string;
  labels?: Partial<TicketLabels>;
  className?: string;
}

const INTL: Record<string, string> = { en: "en-IN", gu: "gu-IN", hi: "hi-IN" };

/** The e-ticket: a paper stub with a still from the film and a counterfoil that tears off on confirmation. */
export function TicketStub(p: TicketStubProps) {
  const L = { ...TICKET_LABELS, ...p.labels };
  const still = useStillCut();
  const d = new Date(p.startsAt);
  const date = new Intl.DateTimeFormat(INTL[p.locale ?? "en"] ?? "en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .toUpperCase();
  const voided =
    p.status === "cancelled" ||
    p.status === "refunded" ||
    p.status === "failed" ||
    p.status === "expired";
  const torn = !!p.torn && !voided;

  return (
    <div className={cn("tk", voided && "tk-void", p.className)}>
      <div className="tk-body">
        <section className="tk-main">
          {p.image && (
            <div className="tk-art" aria-hidden>
              <Image
                src={p.image}
                alt=""
                fill
                sizes="(max-width: 767px) 100vw, 420px"
                unoptimized={!p.image.startsWith("https://image.tmdb.org/")}
              />
            </div>
          )}
          <div className="tk-text">
            <div className="tk-head">
              <p>
                <b>Max Cinema</b> · {L.admit} {p.seats.length}
              </p>
              <p className="tk-serial">{p.serial}</p>
            </div>
            <h3>{p.title}</h3>
            <p className="tk-where">{p.cinema}</p>
            <dl className="tk-facts">
              <div>
                <dt>{L.date}</dt>
                <dd>{date}</dd>
              </div>
              <div>
                <dt>{L.time}</dt>
                <dd>{time}</dd>
              </div>
              <div>
                <dt>{L.screen}</dt>
                <dd>{p.screen}</dd>
              </div>
              <div>
                <dt>{L.format}</dt>
                <dd>
                  {p.format.toUpperCase()} · {p.language}
                </dd>
              </div>
            </dl>
            <div className="tk-seats">
              <div>
                <p>{L.seats}</p>
                <ul data-many={p.seats.length > 4 || undefined}>
                  {p.seats.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="text-right">
                <p>{p.status === "pending" ? L.pending : L.total}</p>
                <b>{inr(p.totalPaise)}</b>
              </div>
            </div>
          </div>
        </section>

        <motion.section
          className="tk-stub"
          data-torn={torn || undefined}
          initial={false}
          animate={torn && !still ? { rotate: 1.6, y: 6, x: 7 } : { rotate: 0, y: 0, x: 0 }}
          transition={{ type: "spring", stiffness: 180, damping: 14, delay: 0.25 }}
          style={{ transformOrigin: "0% 0%" }}
        >
          {p.qrDataUrl && !voided ? (
            <span className="tk-qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.qrDataUrl}
                alt={`QR code for booking ${p.code}`}
                width={152}
                height={152}
              />
            </span>
          ) : (
            <span className="tk-qr tk-qr-off" aria-hidden>
              {voided ? L.cancelled : L.pending}
            </span>
          )}
          <p className="tk-label">{L.booking}</p>
          <p className="tk-code">{p.code}</p>
          {!voided && p.status !== "pending" && <p className="tk-hint">{L.showAtEntry}</p>}
        </motion.section>
      </div>

      {voided && (
        <motion.div
          role="status"
          className="tk-stamp"
          initial={still ? { opacity: 0, rotate: -8 } : { opacity: 0, scale: 1.45, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: -8 }}
          transition={
            still
              ? { duration: 0.12 }
              : { type: "spring", stiffness: 420, damping: 16, delay: 0.15 }
          }
        >
          <span>{L.cancelled}</span>
          {p.refundPaise != null && p.refundPaise > 0 && (
            <small>
              {L.refund} {inr(p.refundPaise)}
            </small>
          )}
        </motion.div>
      )}
      {p.status === "checked_in" && <div className="tk-admitted">{L.admitted}</div>}
    </div>
  );
}
