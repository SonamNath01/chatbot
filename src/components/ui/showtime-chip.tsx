"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { spring } from "@/lib/motion";
import { cn } from "./cn";

export interface ShowtimeChipProps {
  href?: string;
  onClick?: () => void;
  time: string;
  meridiem?: string;
  format?: string;
  occupancy: number;
  soldOut?: boolean;
  fastFilling?: boolean;
  price?: string;
  label?: string;
  size?: "md" | "sm";
  layoutId?: string;
  soldOutLabel?: string;
  fastLabel?: string;
}

/** Time in mono, format micro-label, and a 2px bar showing how full the hall is. */
export function ShowtimeChip({ href, onClick, time, meridiem, format, occupancy, soldOut, fastFilling, price, label, size = "md", layoutId, soldOutLabel = "Housefull", fastLabel = "Fast filling" }: ShowtimeChipProps) {
  const fill = Math.min(1, Math.max(0, occupancy));
  const body = (
    <motion.span
      layoutId={layoutId}
      whileHover={soldOut ? undefined : { y: -2 }}
      whileTap={soldOut ? undefined : { scale: 0.97 }}
      transition={spring.press}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-xs border bg-[var(--bg)] text-left transition-[border-color,box-shadow]",
        size === "md" ? "min-w-[104px] px-3.5 pt-2.5 pb-3" : "min-w-[84px] px-2.5 pt-1.5 pb-2",
        soldOut ? "border-rule text-ink-3 house:border-house-3" : "border-rule-strong hover:border-[var(--fg)] hover:shadow-lift house:border-house-3",
      )}
    >
      <span className="flex items-baseline gap-1">
        <span className={cn("font-mono tabular font-medium", size === "md" ? "text-[17px]" : "text-[15px]", soldOut && "line-through decoration-1")}>{time}</span>
        {meridiem && <span className="font-mono text-[11px] text-ink-3">{meridiem}</span>}
      </span>
      <span className="micro mt-1 flex items-center gap-1.5 text-ink-3">
        {soldOut ? soldOutLabel : fastFilling ? <span className="animate-fast-fill text-caution">{fastLabel}</span> : (format ?? "")}
        {price && !soldOut && !fastFilling && <span aria-hidden>· {price}</span>}
      </span>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-rule house:bg-house-3">
        <span className={cn("block h-full origin-left", soldOut ? "bg-ink-3" : fastFilling ? "bg-caution" : "bg-[var(--fg)]")} style={{ transform: `scaleX(${fill})` }} />
      </span>
    </motion.span>
  );
  const a11y = label ?? `${time}${meridiem ? " " + meridiem : ""}${format ? ", " + format : ""}, ${soldOut ? soldOutLabel : `${Math.round(fill * 100)}% full`}`;
  if (soldOut) return <span aria-label={a11y} aria-disabled className="inline-flex cursor-not-allowed">{body}</span>;
  if (href) return <Link href={href} aria-label={a11y} className="inline-flex rounded-xs">{body}</Link>;
  return <button type="button" onClick={onClick} aria-label={a11y} className="inline-flex rounded-xs">{body}</button>;
}
