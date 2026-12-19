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
  delay?: number;
}

/** Time, a quiet second line, and a bar showing how full the hall is: sage, amber when filling fast. */
export function ShowtimeChip({
  href,
  onClick,
  time,
  meridiem,
  format,
  occupancy,
  soldOut,
  fastFilling,
  price,
  label,
  size = "md",
  layoutId,
  soldOutLabel = "Housefull",
  fastLabel = "Filling fast",
  delay = 0,
}: ShowtimeChipProps) {
  const fill = Math.min(1, Math.max(0.04, occupancy));
  const tone = soldOut ? "text-fg-3" : fastFilling ? "text-amber" : "text-sage";
  const body = (
    <motion.span
      layoutId={layoutId}
      whileHover={soldOut ? undefined : { y: -2 }}
      whileTap={soldOut ? undefined : { scale: 0.96 }}
      transition={spring.press}
      className={cn(
        "relative flex w-full flex-col justify-center overflow-hidden rounded-[14px] text-left transition-[background-color,box-shadow] duration-200",
        size === "md" ? "h-[70px] min-w-[124px] px-4 pb-1.5" : "h-[58px] min-w-[96px] px-3 pb-1",
        soldOut
          ? "bg-fg/3 rim text-fg-3"
          : "bg-fg/6 rim hover:bg-fg/12 hover:shadow-[inset_0_0_0_1px_var(--color-line-2)]",
      )}
    >
      <span className="flex items-baseline gap-1">
        <span
          className={cn(
            "font-[660] tabular-nums",
            size === "md" ? "text-[17px]" : "text-[15px]",
            soldOut && "line-through decoration-1",
          )}
        >
          {time}
        </span>
        {meridiem && <span className="text-fg-2 text-[12.5px] font-[560]">{meridiem}</span>}
      </span>
      <span
        className={cn(
          "text-fg-2 flex items-center gap-1.5 truncate",
          size === "md" ? "text-[13px]" : "text-[12px]",
        )}
      >
        {soldOut ? (
          soldOutLabel
        ) : fastFilling ? (
          <span className="text-amber">{fastLabel}</span>
        ) : (
          (format ?? "")
        )}
        {price && !soldOut && !fastFilling && <span aria-hidden>· {price}</span>}
      </span>
      <i
        aria-hidden
        className={cn(
          "bg-fg/12 absolute bottom-2.5 h-[3px] rounded-full",
          size === "md" ? "inset-x-4" : "inset-x-3",
        )}
      >
        <span
          className={cn("animate-grow block h-full origin-left rounded-full bg-current", tone)}
          style={{ width: `${fill * 100}%`, animationDelay: `${delay}ms` }}
        />
      </i>
    </motion.span>
  );
  const a11y =
    label ??
    `${time}${meridiem ? " " + meridiem : ""}${format ? ", " + format : ""}, ${soldOut ? soldOutLabel : `${Math.round(fill * 100)}% full`}`;
  if (soldOut)
    return (
      <span aria-label={a11y} aria-disabled className="inline-flex cursor-not-allowed">
        {body}
      </span>
    );
  if (href)
    return (
      <Link href={href} aria-label={a11y} className="inline-flex rounded-[14px]">
        {body}
      </Link>
    );
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={a11y}
      className="inline-flex rounded-[14px]"
    >
      {body}
    </button>
  );
}
