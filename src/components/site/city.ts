"use client";
import { useSyncExternalStore } from "react";

const KEY = "ivl:city";
const EVENT = "interval:city";

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

export function useCity() {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) ?? "",
    () => "",
  );
}

export function setCity(slug: string) {
  if (slug) localStorage.setItem(KEY, slug);
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}
