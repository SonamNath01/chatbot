"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui/cn";
import { Icon } from "./icons";

/** Opens the film's trailer (youtube-nocookie) in a centred 16:9 sheet over a dimmed page. */
export function TrailerButton({
  embed,
  label,
  close,
  className,
  children,
}: {
  embed: string;
  label: string;
  close: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const opener = openerRef.current;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      opener?.focus();
    };
  }, [open]);
  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={className}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="fixed inset-0 z-[70] grid place-items-center"
          >
            <div
              className="animate-fade absolute inset-0 bg-[rgb(5_5_4/0.82)]"
              onClick={() => setOpen(false)}
            />
            <div
              className={cn(
                "animate-pop relative aspect-video w-[min(1200px,calc(100vw-2*var(--gutter)),calc((100svh-140px)*16/9))] overflow-hidden rounded-[22px] bg-black shadow-[0_40px_120px_rgb(0_0_0/0.7)]",
              )}
            >
              <iframe
                src={`${embed}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                title={label}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="size-full border-0"
              />
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(false)}
              aria-label={close}
              className="glass hover:bg-fg/22 fixed top-[max(18px,env(safe-area-inset-top))] right-[18px] grid size-11 place-items-center rounded-full transition-transform active:scale-90"
            >
              <Icon name="close" className="size-[22px]" />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
