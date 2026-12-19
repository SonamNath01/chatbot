"use client";
import { motion } from "motion/react";
import { cn } from "./cn";

/** Booking progress as film frames: `FR 02 / 04` with a strip of frames that fill in. */
export function FrameCounter({ step, total, labels, className }: { step: number; total: number; labels?: string[]; className?: string }) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className={cn("flex items-center gap-3", className)} aria-label={`Step ${step} of ${total}${labels?.[step - 1] ? `: ${labels[step - 1]}` : ""}`}>
      <span className="micro tabular">
        FR {pad(step)} <span className="text-ink-3 house:text-house-ink-3">/ {pad(total)}</span>
      </span>
      <span aria-hidden className="flex gap-[3px] border-y border-dashed border-current/40 py-[3px]">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="relative block h-3 w-5 overflow-hidden border border-current/50">
            <motion.span className="absolute inset-0 origin-left bg-current" initial={false} animate={{ scaleX: i < step ? 1 : 0 }} transition={{ duration: 0.4, ease: [0.7, 0, 0.2, 1], delay: i * 0.05 }} />
          </span>
        ))}
      </span>
      {labels?.[step - 1] && <span className="micro hidden text-ink-3 sm:inline house:text-house-ink-3">{labels[step - 1]}</span>}
    </div>
  );
}
