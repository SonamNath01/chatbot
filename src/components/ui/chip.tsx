"use client";
import { motion } from "motion/react";
import { spring } from "@/lib/motion";
import { cn } from "./cn";

export function Chip({
  selected,
  className,
  children,
  ...rest
}: { selected?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      whileTap={{ scale: 0.95 }}
      transition={spring.press}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-[560] whitespace-nowrap transition-colors duration-200",
        selected ? "bg-fg text-bg" : "rim bg-fg/6 text-fg-2 hover:bg-fg/12 hover:text-fg",
        className,
      )}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
}
