"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "./cn";
import { useStillCut } from "./use-reduced-motion";

function useFrames(active: boolean) {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setF((x) => x + 1), 1000 / 24);
    return () => clearInterval(t);
  }, [active]);
  const s = Math.floor(f / 24);
  const p = (n: number) => String(n).padStart(2, "0");
  return `00:${p(Math.floor(s / 60))}:${p(s % 60)}:${p(f % 24)}`;
}

/** The intermission card: loader and transition curtain. */
export function IntervalCard({ className, label = "Interval", sub, fullscreen }: { className?: string; label?: string; sub?: string; fullscreen?: boolean }) {
  const still = useStillCut();
  const tc = useFrames(!still);
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col items-center justify-center bg-house text-house-ink", fullscreen ? "fixed inset-0 z-[90]" : "min-h-[60vh] w-full", className)}>
      <span className="sr-only">Loading</span>
      <div aria-hidden className="flex w-[min(420px,80vw)] flex-col items-center">
        <span className="h-px w-full bg-house-ink/30" />
        <motion.span
          className="my-6 font-display text-[clamp(2.75rem,8vw,4.5rem)] italic leading-none"
          initial={still ? false : { opacity: 0, letterSpacing: "0.12em" }}
          animate={{ opacity: 1, letterSpacing: "0em" }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.1, 1] }}
        >
          {label}
        </motion.span>
        <span className="h-px w-full bg-house-ink/30" />
        <span className="micro mt-4 flex w-full justify-between text-house-ink-3">
          <span>{sub ?? "Please stay seated"}</span>
          <span className="tabular">{tc}</span>
        </span>
      </div>
    </div>
  );
}
