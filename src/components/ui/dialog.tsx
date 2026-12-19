"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { spring } from "@/lib/motion";
import { cn } from "./cn";
import { useStillCut } from "./use-reduced-motion";

function useFocusTrap(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const focusables = () => [...(el?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? [])];
    requestAnimationFrame(() => (focusables()[0] ?? el)?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, onClose]);
  return ref;
}

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  hideTitle?: boolean;
}

export function Dialog({ open, onClose, title, description, children, className, hideTitle }: OverlayProps) {
  const ref = useFocusTrap(open, onClose);
  const id = useId();
  const still = useStillCut();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4">
          <motion.div className="absolute inset-0 bg-ink/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-t`}
            aria-describedby={description ? `${id}-d` : undefined}
            tabIndex={-1}
            initial={still ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={still ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.99 }}
            transition={still ? { duration: 0.12 } : spring.panel}
            className={cn("relative w-full max-w-md bg-paper p-6 text-ink shadow-float outline-none", className)}
          >
            <h2 id={`${id}-t`} className={cn("font-display text-title", hideTitle && "sr-only")}>
              {title}
            </h2>
            {description && (
              <p id={`${id}-d`} className="mt-2 text-ink-2">
                {description}
              </p>
            )}
            <div className={cn(!hideTitle && "mt-5")}>{children}</div>
            <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 grid size-9 place-items-center rounded-xs hover:bg-paper-3">
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Bottom sheet on mobile, right-side panel from md up. */
export function Sheet({ open, onClose, title, description, children, className, hideTitle }: OverlayProps) {
  const ref = useFocusTrap(open, onClose);
  const id = useId();
  const still = useStillCut();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div className="absolute inset-0 bg-ink/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-t`}
            tabIndex={-1}
            initial={still ? { opacity: 0 } : { y: "100%" }}
            animate={{ y: 0, opacity: 1 }}
            exit={still ? { opacity: 0 } : { y: "100%" }}
            transition={still ? { duration: 0.12 } : spring.panel}
            drag={still ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => {
              if (i.offset.y > 120 || i.velocity.y > 600) onClose();
            }}
            className={cn("absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto bg-paper px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-float outline-none md:inset-x-auto md:right-6 md:bottom-6 md:w-[440px] md:px-6", className)}
          >
            <span aria-hidden className="mx-auto mb-4 block h-1 w-10 rounded-full bg-rule-strong md:hidden" />
            <h2 id={`${id}-t`} className={cn("font-display text-title", hideTitle && "sr-only")}>
              {title}
            </h2>
            {description && <p className="mt-1.5 text-ink-2">{description}</p>}
            <div className={cn(!hideTitle && "mt-5")}>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
