"use client";
import { useReducedMotion } from "motion/react";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  return () => mo.disconnect();
};

/** True when the OS asks for reduced motion or the in-site toggle is on. */
export function useStillCut() {
  const os = useReducedMotion();
  const site = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.motion === "reduced",
    () => false,
  );
  return !!os || site;
}
