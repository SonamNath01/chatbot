"use client";
import { motion } from "motion/react";
import { cn } from "./cn";

/** Booking progress: "Step 2 of 4 · Seats" with a row of segments that fill in. */
export function FrameCounter({
  step,
  total,
  labels,
  className,
}: {
  step: number;
  total: number;
  labels?: string[];
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-center gap-3", className)}
      aria-label={`Step ${step} of ${total}${labels?.[step - 1] ? `: ${labels[step - 1]}` : ""}`}
    >
      <span aria-hidden className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="bg-fg/15 relative block h-1 w-6 overflow-hidden rounded-full">
            <motion.span
              className="bg-fg absolute inset-0 origin-left rounded-full"
              initial={false}
              animate={{ scaleX: i < step ? 1 : 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: i * 0.05 }}
            />
          </span>
        ))}
      </span>
      {labels?.[step - 1] && (
        <span className="text-fg-2 hidden text-[14px] font-[560] sm:inline">
          {labels[step - 1]}
        </span>
      )}
    </div>
  );
}
