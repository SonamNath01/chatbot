"use client";

import { motion, useReducedMotion } from "motion/react";

/** Film-reel typing indicator: a spinning reel with a frame counter. */
export function ReelIndicator({ label }: { label: string }) {
  const reduced = useReducedMotion();
  return (
    <div className="text-ink-3 flex items-center gap-3 py-2" role="status" aria-label={label}>
      <motion.svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        aria-hidden
        animate={reduced ? undefined : { rotate: 360 }}
        transition={{ repeat: Infinity, duration: 2.4, ease: "linear" }}
        className="text-ink"
      >
        <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle
            key={a}
            cx={(12 + 5.6 * Math.cos((a * Math.PI) / 180)).toFixed(2)}
            cy={(12 + 5.6 * Math.sin((a * Math.PI) / 180)).toFixed(2)}
            r="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        ))}
      </motion.svg>
      <span className="micro">{label}</span>
      <FrameDots reduced={!!reduced} />
    </div>
  );
}

function FrameDots({ reduced }: { reduced: boolean }) {
  return (
    <span className="flex gap-[3px]" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <motion.span
          key={i}
          className="block h-[7px] w-[5px] border border-current"
          animate={
            reduced
              ? undefined
              : { backgroundColor: ["rgba(17,17,16,0)", "rgba(17,17,16,0.8)", "rgba(17,17,16,0)"] }
          }
          transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.15, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}
