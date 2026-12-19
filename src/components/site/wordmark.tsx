import { cn } from "@/components/ui/cn";

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-display inline-flex items-baseline [font-family:var(--font-latin-display),serif] leading-none italic",
        className,
      )}
    >
      Inter
      <span
        aria-hidden
        className="bg-exit mx-[0.07em] inline-block h-[0.62em] w-[0.075em] translate-y-[0.04em] not-italic"
      />
      val
    </span>
  );
}
