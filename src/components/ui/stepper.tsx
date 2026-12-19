"use client";
import { motion } from "motion/react";
import { spring } from "@/lib/motion";
import { cn } from "./cn";
import { Odometer } from "./odometer";

export function Stepper({ value, onChange, min = 0, max = 10, label, className }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string; className?: string }) {
  const btn = "grid size-9 place-items-center rounded-xs border border-rule-strong text-lg leading-none transition-colors hover:border-[var(--fg)] disabled:opacity-35 house:border-house-3";
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-2", className)}>
      <motion.button type="button" whileTap={{ scale: 0.9 }} transition={spring.press} className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Decrease ${label}`}>
        <span aria-hidden>−</span>
      </motion.button>
      <span className="w-6 text-center font-mono tabular" aria-live="polite">
        <Odometer value={value} />
      </span>
      <motion.button type="button" whileTap={{ scale: 0.9 }} transition={spring.press} className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Increase ${label}`}>
        <span aria-hidden>+</span>
      </motion.button>
    </div>
  );
}
