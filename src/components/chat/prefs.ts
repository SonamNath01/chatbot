"use client";

import { useSyncExternalStore } from "react";

export interface Prefs {
  size: number;
  voice: boolean;
  muted: boolean;
  senior: boolean;
  easy: boolean;
  contrast: boolean;
  lite: boolean;
}

export const SIZES = [0.9, 1, 1.12, 1.25, 1.4];
const KEY = "ivl:chat:prefs";
const DEFAULTS: Prefs = {
  size: 1,
  voice: false,
  muted: false,
  senior: false,
  easy: false,
  contrast: false,
  lite: false,
};

let cache: Prefs | null = null;
const listeners = new Set<() => void>();

function read(): Prefs {
  if (cache) return cache;
  try {
    const legacy = localStorage.getItem("ivl:chat:autospeak") === "1";
    cache = { ...DEFAULTS, voice: legacy, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache!;
}

export function setPrefs(patch: Partial<Prefs>) {
  cache = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const usePrefs = () => useSyncExternalStore(subscribe, read, () => DEFAULTS);

/** Senior and easy-read modes never go below the large text step. */
export const zoomOf = (p: Prefs) => SIZES[Math.max(p.size, p.senior || p.easy ? 3 : 0)];
export const speechRate = (p: Prefs) => (p.senior ? 0.82 : 1.02);
export const speaks = (p: Prefs) => p.voice && !p.muted;
