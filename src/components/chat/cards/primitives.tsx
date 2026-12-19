"use client";

import { motion } from "motion/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { spring } from "@/lib/motion";

export function CardShell({ label, children, tone = "paper", className = "" }: { label?: ReactNode; children: ReactNode; tone?: "paper" | "house"; className?: string }) {
  return (
    <div className={`border ${tone === "house" ? "border-house-3 bg-house text-house-ink" : "border-rule bg-paper text-ink"} ${className}`}>
      {label ? <div className={`micro flex items-center justify-between border-b px-3.5 py-2 ${tone === "house" ? "border-house-3 text-house-ink-3" : "border-rule text-ink-3"}`}>{label}</div> : null}
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "ink" | "accent" | "ghost" | "line"; size?: "s" | "m" };

export function Btn({ variant = "ink", size = "m", className = "", children, ...rest }: BtnProps) {
  const v = {
    ink: "bg-ink text-paper hover:bg-ink-2",
    accent: "bg-exit text-white hover:bg-exit-ink",
    ghost: "text-ink hover:bg-paper-3",
    line: "border border-rule-strong text-ink hover:border-ink",
  }[variant];
  const s = size === "s" ? "h-9 px-3 text-[13px]" : "h-11 px-4 text-sm";
  return (
    <motion.button
      whileTap={rest.disabled ? undefined : { scale: 0.96 }}
      transition={spring.press}
      className={`inline-flex items-center justify-center gap-2 rounded-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${s} ${v} ${className}`}
      {...(rest as object)}
    >
      {children}
    </motion.button>
  );
}

export function Row({ k, v, strong = false }: { k: ReactNode; v: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "pt-2 text-[15px] font-semibold" : "text-[13px] text-ink-2"}`}>
      <span>{k}</span>
      <span className="font-mono tabular">{v}</span>
    </div>
  );
}

/** Perforated tear line used on stubs. */
export function Perforation({ tone = "paper" }: { tone?: "paper" | "house" }) {
  const c = tone === "house" ? "var(--color-house)" : "var(--color-paper-2)";
  return (
    <div className="relative h-4" aria-hidden>
      <span className="absolute top-1/2 -left-[9px] h-4 w-4 -translate-y-1/2 rounded-full border border-rule" style={{ background: c }} />
      <span className="absolute top-1/2 -right-[9px] h-4 w-4 -translate-y-1/2 rounded-full border border-rule" style={{ background: c }} />
      <span className="absolute top-1/2 right-3 left-3 border-t border-dashed border-rule-strong" />
    </div>
  );
}
