"use client";
import { motion } from "motion/react";
import { spring } from "@/lib/motion";
import { cn } from "./cn";

export function Chip({ selected, className, children, ...rest }: { selected?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      whileTap={{ scale: 0.96 }}
      transition={spring.press}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-xs border px-3 text-sm transition-colors",
        selected ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]" : "border-rule-strong bg-transparent text-[var(--fg)] hover:border-[var(--fg)] house:border-house-3",
        className,
      )}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
}
