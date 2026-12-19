"use client";
import { useEffect, useState } from "react";
import { HOLD_MINUTES } from "@/lib/booking/pricing";
import { fmt } from "@/lib/i18n";
import { cn } from "@/components/ui/cn";

/** The hold countdown: an amber ring that drains, turning coral for the last 30 seconds. */
export function HoldTimer({
  expiresAt,
  onExpire,
  aria,
  label,
  className,
}: {
  expiresAt: string | null;
  onExpire?: () => void;
  aria: string;
  /** Visible text around the time, e.g. "Seats held for {time}". */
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
  const low = s <= 30;
  return (
    <span
      role="timer"
      aria-live={low ? "assertive" : "off"}
      aria-label={fmt(aria, { m: Math.floor(s / 60), s: s % 60 })}
      data-tone={low ? "low" : undefined}
      className={cn("bk-timer", className)}
      style={{ "--p": Math.min(1, left / (HOLD_MINUTES * 60_000)) } as React.CSSProperties}
    >
      <svg viewBox="0 0 22 22" aria-hidden>
        <circle cx="11" cy="11" r="8" />
        <circle cx="11" cy="11" r="8" />
      </svg>
      <span>
        {fmt(label ?? "{time}", {
          time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`,
        })}
      </span>
    </span>
  );
}
