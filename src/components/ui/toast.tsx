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
  const item: ToastItem = {
    ...(typeof t === "string" ? { title: t } : t),
    id: nextId++,
    at: new Date(),
  };
  listeners.forEach((l) => l(item));
  return item.id;
}

const TONE: Record<NonNullable<ToastInput["tone"]>, string> = {
  neutral: "bg-fg",
  success: "bg-sage",
  warning: "bg-amber",
  error: "bg-coral",
  live: "bg-amber",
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
    <div
      aria-live="polite"
      aria-atomic="false"
      className={cn(
        "pointer-events-none fixed bottom-4 left-4 z-[80] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2",
        className,
      )}
    >
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={spring.panel}
            role={t.tone === "error" ? "alert" : "status"}
            className="material text-fg pointer-events-auto flex gap-3 rounded-[18px] p-4 pr-5 shadow-[inset_0_0_0_1px_var(--color-line-2),0_18px_50px_rgb(0_0_0/0.45)]"
          >
            <span
              aria-hidden
              className={cn(
                "mt-1.5 block size-2 shrink-0 rounded-full",
                TONE[t.tone ?? "neutral"],
                t.tone === "live" && "animate-fast-fill",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] leading-snug font-[620]">{t.title}</p>
                <time className="text-fg-3 text-[12px] tabular-nums">
                  {t.at.toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                </time>
              </div>
              {t.body && <p className="text-fg-2 mt-0.5 text-sm">{t.body}</p>}
              {t.action && (
                <button
                  type="button"
                  className="bg-fg text-bg mt-2.5 h-8 rounded-full px-3.5 text-[13.5px] font-[620] transition-transform active:scale-95"
                  onClick={t.action.onClick}
                >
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
