"use client";
import { motion } from "motion/react";
import { spring } from "@/lib/motion";
import { cn } from "./cn";
import { Odometer } from "./odometer";

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 10,
  label,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
  className?: string;
}) {
  const btn =
    "bg-fg/8 hover:bg-fg/16 grid size-10 place-items-center rounded-full transition-colors disabled:opacity-30 disabled:pointer-events-none";
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex items-center gap-1.5", className)}
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        transition={spring.press}
        className={btn}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`Decrease ${label}`}
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M5 12h14" />
        </svg>
      </motion.button>
      <span className="w-7 text-center text-[17px] font-[660] tabular-nums" aria-live="polite">
        <Odometer value={value} />
      </span>
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        transition={spring.press}
        className={btn}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </motion.button>
    </div>
  );
}
