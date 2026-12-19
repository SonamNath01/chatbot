"use client";
import { cn } from "./cn";

/** Full-bleed loading state: the Interval mark breathing over a slow amber sweep. */
export function IntervalCard({
  className,
  label,
  sub,
  fullscreen,
}: {
  className?: string;
  label?: string;
  sub?: string;
  fullscreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "bg-bg text-fg flex flex-col items-center justify-center gap-5",
        fullscreen ? "fixed inset-0 z-[90]" : "min-h-[60vh] w-full",
        className,
      )}
    >
      <span className="sr-only">{label ?? "Loading"}</span>
      <span
        aria-hidden
        className="bg-fg grid size-11 animate-pulse grid-cols-[5px_5px] place-content-center gap-[5px] rounded-[11px]"
      >
        <i className="bg-bg block h-[17px] rounded-[2px]" />
        <i className="bg-bg block h-[17px] rounded-[2px]" />
      </span>
      <span
        aria-hidden
        className="bg-fg/10 relative block h-[3px] w-40 overflow-hidden rounded-full"
      >
        <span className="animate-shimmer absolute inset-0 bg-[linear-gradient(90deg,transparent_0%,var(--color-amber)_50%,transparent_100%)] bg-[length:200%_100%]" />
      </span>
      {(label || sub) && (
        <span aria-hidden className="text-fg-2 text-[15px] font-[560]">
          {sub ?? label}
        </span>
      )}
    </div>
  );
}
