"use client";

import { motion } from "motion/react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { SeatGlyph } from "@/components/ui/seat-glyph";
import type { ChatPlan } from "@/lib/types";
import { filmTerms } from "@/messages/chat/terms";
import { useCountdown } from "./cards/order";
import { Art } from "./cards/primitives";
import { useChatCtx } from "./context";
import { slipSlots } from "./flow";
import { fill, inr, mmss } from "./format";
import { MinIcon } from "./icons";

const TOUCH = "(max-width: 767px), (pointer: coarse)";
const useTouch = () =>
  useSyncExternalStore(
    (on) => {
      const mq = matchMedia(TOUCH);
      mq.addEventListener("change", on);
      return () => mq.removeEventListener("change", on);
    },
    () => matchMedia(TOUCH).matches,
    () => false,
  );

/** The guest's ticket, printed part by part as they settle it. Tapping a printed part reopens it. */
export function Slip({ plan, holdExpiresAt }: { plan: ChatPlan; holdExpiresAt: string | null }) {
  const { t, locale, chat, reduced } = useChatCtx();
  const touch = useTouch();
  const [open, setOpen] = useState(false);
  const left = useCountdown(holdExpiresAt);
  const slots = slipSlots(plan, locale);
  const label: Record<keyof typeof slots, string> = {
    film: t.mx.steps[0],
    ...t.mx.slip,
    date: t.mx.slip.day,
    seats: t.seats,
  };
  const full = touch && open;
  const part = (key: keyof typeof slots, i: number, extra?: ReactNode) => {
    const { value, change } = slots[key];
    const shown = key === "date" && !full ? slots.date.short : value;
    const name = label[key];
    const inner = (
      <>
        <small className={full ? undefined : "sr-only"}>{name}</small>
        {value ? (
          <span key={value} className="ink" style={{ ["--i" as string]: i }}>
            {extra}
            {shown}
          </span>
        ) : full ? null : (
          <i aria-hidden>{name}</i>
        )}
      </>
    );
    if (!value)
      return (
        <span className="part" data-part={key} data-blank="">
          {inner}
        </span>
      );
    const ask = fill(t.mx.slip.change, {
      part: t.mx.slip.change.startsWith("{part}") ? name : name.toLowerCase(),
    });
    return (
      <button
        type="button"
        className="part"
        data-part={key}
        title={ask}
        aria-label={`${name}: ${value}. ${ask}`}
        disabled={chat.busy}
        inert={touch && !open}
        onClick={() => {
          setOpen(false);
          chat.send({ message: `/change ${change}`, display: ask });
        }}
      >
        {inner}
      </button>
    );
  };
  const summary = Object.values(slots).flatMap((s) => s.value ?? []);
  const hold = holdExpiresAt ? (
    <span
      className="hold"
      role="timer"
      aria-live="off"
      aria-label={left > 0 ? fill(t.holdEndsIn, { time: mmss(left) }) : t.holdExpired}
      data-low={left <= 120_000 ? "" : undefined}
    >
      {left > 0 ? mmss(left) : t.holdExpired}
    </span>
  ) : null;
  return (
    <motion.section
      className="c-slip"
      aria-label={t.mx.steps[5]}
      initial={reduced ? false : { height: 0 }}
      animate={{ height: "auto" }}
      exit={{ height: 0, transition: { duration: reduced || plan.held ? 0 : 0.35 } }}
      transition={{ duration: reduced ? 0.12 : 0.55, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="paper" data-open={full ? "" : undefined}>
        {plan.film ? (
          <span className="still" key={plan.film.id}>
            <Art src={plan.film.backdropUrl ?? plan.film.posterUrl} sizes="120px" />
          </span>
        ) : null}
        <div className="main">
          {part("film", 0)}
          <div className="line">
            {part("place", 1)}
            {part("date", 2)}
            {part("time", 3)}
          </div>
        </div>
        <div className="foil">
          {part("seats", 4, plan.seats?.length ? null : <SeatGlyph />)}
          <div className="line">
            {plan.totalPaise ? (
              <span className="part" data-part="total">
                <small className={full ? undefined : "sr-only"}>{t.total}</small>
                <span key={plan.totalPaise} className="ink" style={{ ["--i" as string]: 5 }}>
                  {inr(plan.totalPaise)}
                </span>
              </span>
            ) : plan.category && !plan.seats ? (
              <span className="part">
                <span className="ink" style={{ ["--i" as string]: 5 }}>
                  {filmTerms(locale).seat[plan.category]}
                </span>
              </span>
            ) : null}
            {hold}
          </div>
        </div>
        {touch ? (
          <button
            type="button"
            className="tap"
            aria-expanded={open}
            aria-label={`${t.mx.steps[5]}: ${summary.join(", ")}`}
            onClick={() => setOpen(!open)}
          >
            <MinIcon />
          </button>
        ) : null}
      </div>
    </motion.section>
  );
}
