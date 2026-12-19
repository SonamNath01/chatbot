"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "./cn";
import { useStillCut } from "./use-reduced-motion";

/** Hold countdown as a film reel: rotates once a minute; caution under 2 minutes, exit under 30s. */
export function ReelTimer({ expiresAt, onExpire, label = "Seats held for", className }: { expiresAt: string | null; onExpire?: () => void; label?: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  const still = useStillCut();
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
  const tone = s <= 30 ? "text-exit" : s <= 120 ? "text-caution" : "";
  const deg = ((left / 1000) % 60) * -6;
  return (
    <div className={cn("inline-flex items-center gap-2.5", tone, className)} role="timer" aria-live={s <= 30 ? "assertive" : "off"} aria-label={`${label} ${Math.floor(s / 60)} minutes ${s % 60} seconds`}>
      <motion.svg viewBox="0 0 24 24" className="size-6" aria-hidden style={{ rotate: still ? 0 : deg }}>
        <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle key={a} cx={12 + 5.6 * Math.cos((a * Math.PI) / 180)} cy={12 + 5.6 * Math.sin((a * Math.PI) / 180)} r="2.1" fill="none" stroke="currentColor" strokeWidth="1.2" />
        ))}
      </motion.svg>
      <span className="flex flex-col leading-none">
        <span className="micro text-ink-3 house:text-house-ink-3">{label}</span>
        <span className="mt-1 font-mono text-lg tabular">
          {mm}:{ss}
        </span>
      </span>
    </div>
  );
}
