"use client";
import { motion } from "motion/react";
import { formatINR } from "@/lib/money";
import type { BookingStatus } from "@/lib/types";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";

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
  status: BookingStatus;
  refundPaise?: number | null;
  torn?: boolean;
  accent?: string;
  locale?: string;
  labels?: Partial<TicketLabels>;
  className?: string;
  compact?: boolean;
}

const INTL: Record<string, string> = { en: "en-IN", gu: "gu-IN", hi: "hi-IN" };

/** A real cinema stub: main body and counterfoil divided by a perforation. Tears on confirmation; voids with a stamp. */
export function TicketStub(p: TicketStubProps) {
  const L = { ...TICKET_LABELS, ...p.labels };
  const still = useStillCut();
  const d = new Date(p.startsAt);
  const loc = INTL[p.locale ?? "en"] ?? "en-IN";
  const date = new Intl.DateTimeFormat(loc, { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(d).toUpperCase();
  const voided = p.status === "cancelled" || p.status === "refunded" || p.status === "failed" || p.status === "expired";
  const torn = !!p.torn && !voided;

  const row = (k: string, v: React.ReactNode, mono = true) => (
    <div className="flex flex-col gap-1">
      <dt className="micro text-ink-3">{k}</dt>
      <dd className={cn("text-[15px] leading-tight", mono && "font-mono tabular")}>{v}</dd>
    </div>
  );

  return (
    <div className={cn("@container relative", p.className)}>
      <div className={cn("relative flex flex-col text-ink @[560px]:flex-row", voided && "[filter:grayscale(.55)] opacity-85")}>
        <section
          className="relative flex-1 bg-paper p-6 shadow-lift ring-1 ring-rule @[560px]:p-8 [mask:radial-gradient(circle_11px_at_0_100%,#0000_10.5px,#000_11px)_bottom_left/51%_100%_no-repeat,radial-gradient(circle_11px_at_100%_100%,#0000_10.5px,#000_11px)_bottom_right/51%_100%_no-repeat] @[560px]:[mask:radial-gradient(circle_11px_at_100%_0,#0000_10.5px,#000_11px)_top_right/100%_51%_no-repeat,radial-gradient(circle_11px_at_100%_100%,#0000_10.5px,#000_11px)_bottom_right/100%_51%_no-repeat]"
        >
          <div className="flex items-start justify-between gap-4">
            <p className="micro text-exit" style={p.accent ? { color: p.accent } : undefined}>
              Interval · {L.admit} {p.seats.length}
            </p>
            <p className="micro text-ink-3 tabular">{p.serial}</p>
          </div>
          <h3 className={cn("mt-4 font-display leading-[0.95]", p.compact ? "text-[2rem]" : "text-[clamp(2.2rem,5cqi,3.4rem)]")}>{p.title}</h3>
          <p className="mt-2 text-ink-2">{p.cinema}</p>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-rule pt-5 @[420px]:grid-cols-4">
            {row(L.date, date, false)}
            {row(L.time, time)}
            {row(L.screen, p.screen, false)}
            {row(L.format, `${p.format.toUpperCase()} · ${p.language}`, false)}
          </dl>
          <div className="mt-5 flex items-end justify-between gap-4 border-t border-dashed border-rule-strong pt-4">
            <div>
              <p className="micro text-ink-3">{L.seats}</p>
              <p className="mt-1 font-mono text-[clamp(1.3rem,4cqi,1.75rem)] font-medium tracking-tight tabular">{p.seats.join(" ")}</p>
            </div>
            <div className="text-right">
              <p className="micro text-ink-3">{L.total}</p>
              <p className="mt-1 font-mono text-lg tabular">{formatINR(p.totalPaise)}</p>
            </div>
          </div>
        </section>

        <div aria-hidden className="relative z-10 h-0 @[560px]:h-auto @[560px]:w-0">
          <span className="absolute inset-x-4 -top-px h-0.5 border-t-2 border-dotted border-rule-strong @[560px]:inset-x-auto @[560px]:inset-y-4 @[560px]:top-auto @[560px]:left-[-1px] @[560px]:h-auto @[560px]:w-0.5 @[560px]:border-t-0 @[560px]:border-l-2" />
        </div>

        <motion.section
          initial={false}
          animate={torn && !still ? { rotate: 4, y: 14, x: 6 } : { rotate: 0, y: 0, x: 0 }}
          transition={{ type: "spring", stiffness: 180, damping: 14, delay: 0.25 }}
          style={{ transformOrigin: "0% 0%" }}
          className={cn(
            "relative flex flex-col items-center justify-center gap-3 bg-paper p-6 shadow-lift ring-1 ring-rule @[560px]:w-[240px]",
            "[mask:radial-gradient(circle_11px_at_0_0,#0000_10.5px,#000_11px)_top_left/51%_100%_no-repeat,radial-gradient(circle_11px_at_100%_0,#0000_10.5px,#000_11px)_top_right/51%_100%_no-repeat] @[560px]:[mask:radial-gradient(circle_11px_at_0_0,#0000_10.5px,#000_11px)_top_left/100%_51%_no-repeat,radial-gradient(circle_11px_at_0_100%,#0000_10.5px,#000_11px)_bottom_left/100%_51%_no-repeat]",
            torn && "[clip-path:polygon(0_2%,4%_0,10%_1.5%,16%_0,24%_2%,32%_0,40%_1%,48%_0,56%_2%,64%_0,72%_1.5%,80%_0,88%_2%,96%_0,100%_1%,100%_100%,0_100%)] @[560px]:[clip-path:polygon(2%_0,100%_0,100%_100%,1%_100%,0_96%,2.5%_90%,0_82%,3%_74%,0.5%_66%,3%_58%,0_50%,2.5%_42%,0.5%_34%,3%_26%,0_18%,2.5%_10%,0_4%)]",
          )}
        >
          {p.qrDataUrl && !voided ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.qrDataUrl} alt={`QR code for booking ${p.code}`} width={168} height={168} className="size-[168px]" />
          ) : (
            <div aria-hidden className="grid size-[168px] place-items-center border border-dashed border-rule-strong">
              <span className="micro text-ink-3">{voided ? L.cancelled : L.pending}</span>
            </div>
          )}
          <p className="micro text-ink-3">{L.booking}</p>
          <p className="-mt-2 font-mono text-xl font-semibold tracking-[0.12em]">{p.code}</p>
          {!voided && <p className="text-center text-xs text-ink-3">{L.showAtEntry}</p>}
        </motion.section>
      </div>

      {voided && (
        <motion.div
          role="status"
          initial={still ? { opacity: 0, rotate: -8 } : { opacity: 0, scale: 1.45, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: -8 }}
          transition={still ? { duration: 0.12 } : { type: "spring", stiffness: 420, damping: 16, delay: 0.15 }}
          className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="border-[3px] border-exit px-5 py-2.5 text-center font-mono font-semibold tracking-[0.16em] text-exit uppercase [text-shadow:0_0_1px_rgb(200_35_27/.6)] mix-blend-multiply" style={{ boxShadow: "inset 0 0 0 1px rgb(200 35 27 / .35)" }}>
            <span className="block text-xl">{L.cancelled}</span>
            {p.refundPaise != null && p.refundPaise > 0 && (
              <span className="mt-1 block text-sm">
                {L.refund} {formatINR(p.refundPaise)}
              </span>
            )}
          </div>
        </motion.div>
      )}
      {p.status === "checked_in" && (
        <div className="pointer-events-none absolute top-6 right-6 z-20 rotate-6 border-2 border-go px-3 py-1 font-mono text-xs font-semibold tracking-[0.16em] text-go uppercase">{L.admitted}</div>
      )}
    </div>
  );
}
