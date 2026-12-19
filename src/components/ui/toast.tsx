"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { spring } from "@/lib/motion";
import { cn } from "./cn";

export interface ToastInput {
  title: string;
  body?: string;
  tone?: "neutral" | "success" | "warning" | "error" | "live";
  duration?: number;
  action?: { label: string; onClick: () => void };
}
interface ToastItem extends ToastInput {
  id: number;
  at: Date;
}

type Listener = (t: ToastItem) => void;
const listeners = new Set<Listener>();
let nextId = 1;

/** Show a toast from anywhere on the client. A <Toaster/> must be mounted (SiteShell mounts one). */
export function toast(t: ToastInput | string) {
  const item: ToastItem = { ...(typeof t === "string" ? { title: t } : t), id: nextId++, at: new Date() };
  listeners.forEach((l) => l(item));
  return item.id;
}

const TONE: Record<NonNullable<ToastInput["tone"]>, string> = {
  neutral: "bg-ink",
  success: "bg-go",
  warning: "bg-caution",
  error: "bg-exit",
  live: "bg-exit",
};

export function Toaster({ className }: { className?: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const l: Listener = (t) => {
      setItems((xs) => [...xs.slice(-3), t]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), t.duration ?? 4200);
    };
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return (
    <div aria-live="polite" aria-atomic="false" className={cn("pointer-events-none fixed bottom-4 left-4 z-[80] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2", className)}>
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: -24 }}
            transition={spring.panel}
            role={t.tone === "error" ? "alert" : "status"}
            className="pointer-events-auto flex gap-3 bg-paper p-3.5 pr-4 text-ink shadow-float ring-1 ring-rule"
          >
            <span aria-hidden className={cn("mt-1.5 block size-2 shrink-0 rounded-full", TONE[t.tone ?? "neutral"], t.tone === "live" && "animate-fast-fill")} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-medium leading-snug">{t.title}</p>
                <time className="font-mono text-[11px] text-ink-3 tabular">{t.at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })}</time>
              </div>
              {t.body && <p className="mt-0.5 text-sm text-ink-2">{t.body}</p>}
              {t.action && (
                <button type="button" className="mt-2 text-sm font-medium underline underline-offset-4" onClick={t.action.onClick}>
                  {t.action.label}
                </button>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
