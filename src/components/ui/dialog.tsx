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
    const focusables = () => [
      ...(el?.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])',
      ) ?? []),
    ];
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

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
  hideTitle,
}: OverlayProps) {
  const ref = useFocusTrap(open, onClose);
  const id = useId();
  const still = useStillCut();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4">
          <motion.div
            className="absolute inset-0 bg-[rgb(5_5_4/0.6)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
          />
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
            className={cn(
              "bg-bg-1 text-fg relative w-full max-w-md rounded-[22px] p-6 shadow-[inset_0_0_0_1px_var(--color-line),0_40px_120px_rgb(0_0_0/0.7)] outline-none md:p-7",
              className,
            )}
          >
            <h2 id={`${id}-t`} className={cn("h2 pr-10", hideTitle && "sr-only")}>
              {title}
            </h2>
            {description && (
              <p id={`${id}-d`} className="text-fg-2 mt-2">
                {description}
              </p>
            )}
            <div className={cn(!hideTitle && "mt-5")}>{children}</div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="bg-fg/8 hover:bg-fg/16 absolute top-4 right-4 grid size-10 place-items-center rounded-full transition-[background-color,transform] duration-200 active:scale-90"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                aria-hidden
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6 6 18" />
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
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  className,
  hideTitle,
}: OverlayProps) {
  const ref = useFocusTrap(open, onClose);
  const id = useId();
  const still = useStillCut();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            className="absolute inset-0 bg-[rgb(5_5_4/0.6)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
          />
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
            className={cn(
              "material text-fg absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[22px] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[inset_0_0_0_1px_var(--color-line-2),0_-20px_60px_rgb(0_0_0/0.5)] outline-none md:inset-x-auto md:right-6 md:bottom-6 md:w-[440px] md:rounded-[22px] md:px-6 md:pt-6",
              className,
            )}
          >
            <span
              aria-hidden
              className="bg-fg/25 mx-auto mb-4 block h-1 w-10 rounded-full md:hidden"
            />
            <h2 id={`${id}-t`} className={cn("h2 pr-10", hideTitle && "sr-only")}>
              {title}
            </h2>
            {description && <p className="text-fg-2 mt-1.5">{description}</p>}
            <div className={cn(!hideTitle && "mt-5")}>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
