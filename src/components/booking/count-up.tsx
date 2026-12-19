"use client";
import { useEffect, useRef, useState } from "react";
import { inr } from "./format";

/** Counts a rupee amount up or down to its new value. */
export function CountUp({ paise, className }: { paise: number; className?: string }) {
  const [shown, setShown] = useState(paise);
  const cur = useRef(paise);
  useEffect(() => {
    const from = cur.current;
    if (from === paise) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = still ? 1 : Math.min(1, (now - t0) / 450);
      const v =
        k === 1 ? paise : Math.round((from + (paise - from) * (1 - (1 - k) ** 4)) / 100) * 100;
      cur.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [paise]);
  return <span className={className}>{inr(shown)}</span>;
}
