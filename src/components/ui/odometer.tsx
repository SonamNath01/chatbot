"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useStillCut } from "./use-reduced-motion";

/** Rolls each changed character up (increase) or down (decrease), like a mechanical counter. */
export function Odometer({
  value,
  format = (v: number) => String(v),
  className,
}: {
  value: number;
  format?: (v: number) => string;
  className?: string;
}) {
  const [prev, setPrev] = useState(value);
  const [dir, setDir] = useState(1);
  if (value !== prev) {
    setPrev(value);
    setDir(value > prev ? 1 : -1);
  }
  const still = useStillCut();
  const text = format(value);
  return (
    <span className={className} aria-label={text}>
      <span
        aria-hidden
        className="tabular inline-flex overflow-hidden"
        style={{ height: "1.2em", lineHeight: "1.2em" }}
      >
        {[...text].map((ch, i) => {
          const key = `${text.length - i}-${ch}`;
          if (!/\d/.test(ch)) return <span key={`s${text.length - i}`}>{ch}</span>;
          return (
            <span key={`d${text.length - i}`} className="relative inline-block">
              <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                <motion.span
                  key={key}
                  custom={dir}
                  className="inline-block"
                  initial={still ? { opacity: 0 } : { y: `${dir * 100}%`, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={still ? { opacity: 0 } : { y: `${-dir * 100}%`, opacity: 0 }}
                  transition={
                    still ? { duration: 0.12 } : { type: "spring", stiffness: 420, damping: 32 }
                  }
                >
                  {ch}
                </motion.span>
              </AnimatePresence>
            </span>
          );
        })}
      </span>
    </span>
  );
}
