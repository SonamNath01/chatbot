"use client";
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  const mq = matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => {
    mo.disconnect();
    mq.removeEventListener("change", cb);
  };
};

/** True when the OS asks for reduced motion or the in-site toggle is on. False while hydrating. */
export function useStillCut() {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.motion === "reduced" || matchMedia(QUERY).matches,
    () => false,
  );
}
