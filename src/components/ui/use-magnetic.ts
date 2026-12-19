"use client";
import { useMotionValue, useSpring, type MotionValue } from "motion/react";
import { useCallback, useRef } from "react";
import { useStillCut } from "./use-reduced-motion";

/** Pulls an element up to `max` px toward a fine pointer. Desktop only. */
export function useMagnetic<T extends HTMLElement>(
  max = 6,
): {
  ref: React.RefObject<T | null>;
  x: MotionValue<number>;
  y: MotionValue<number>;
  onPointerMove: (e: React.PointerEvent<T>) => void;
  onPointerLeave: () => void;
} {
  const ref = useRef<T>(null);
  const still = useStillCut();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const x = useSpring(rx, { stiffness: 300, damping: 20, mass: 0.4 });
  const y = useSpring(ry, { stiffness: 300, damping: 20, mass: 0.4 });
  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (still || e.pointerType !== "mouse" || !ref.current) return;
      const r = ref.current.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      rx.set(dx * max);
      ry.set(dy * max);
    },
    [max, rx, ry, still],
  );
  const onPointerLeave = useCallback(() => {
    rx.set(0);
    ry.set(0);
  }, [rx, ry]);
  return { ref, x, y, onPointerMove, onPointerLeave };
}
