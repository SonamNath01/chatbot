"use client";
import { useEffect, useState } from "react";
import { HOLD_MINUTES } from "@/lib/booking/pricing";
import { cn } from "./cn";

/** Hold countdown as a draining ring: amber under 2 minutes, coral under 30 seconds. */
export function ReelTimer({
  expiresAt,
  onExpire,
  label = "Seats held for",
  className,
}: {
  expiresAt: string | null;
  onExpire?: () => void;
  label?: string;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [expiresAt]);
  const left = expiresAt ? Math.max(0, new Date(expiresAt).getTime() - now) : 0;
  useEffect(() => {
    if (expiresAt && left === 0) onExpire?.();
  }, [left, expiresAt, onExpire]);
  if (!expiresAt) return null;
  const s = Math.ceil(left / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  const tone = s <= 30 ? "text-coral" : s <= 120 ? "text-amber" : "text-fg";
  const frac = Math.min(1, left / (HOLD_MINUTES * 60_000));
  return (
    <div
      className={cn("inline-flex items-center gap-2.5", tone, className)}
      role="timer"
      aria-live={s <= 30 ? "assertive" : "off"}
      aria-label={`${label} ${Math.floor(s / 60)} minutes ${s % 60} seconds`}
    >
      <svg viewBox="0 0 24 24" className="size-7 -rotate-90" aria-hidden>
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="2.4"
        />
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${frac} 1`}
          className="transition-[stroke-dasharray] duration-300"
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-fg-3 text-[12.5px] font-[560]">{label}</span>
        <span className="mt-1 text-[18px] font-[680] tabular-nums">
          {mm}:{ss}
        </span>
      </span>
    </div>
  );
}
