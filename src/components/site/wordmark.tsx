import { cn } from "@/components/ui/cn";

/** The pause mark (two bars: the interval) and the wide wordmark. */
export function Wordmark({ className, markOnly }: { className?: string; markOnly?: boolean }) {
  return (
    <span
      data-brand-wordmark
      className={cn(
        "inline-flex items-center gap-[0.48em] text-[21px] leading-none font-[760] tracking-[-0.035em] [font-stretch:125%]",
        className,
      )}
    >
      <span
        aria-hidden
        className="bg-fg grid size-[1.33em] shrink-0 grid-cols-[0.19em_0.19em] place-content-center gap-[0.19em] rounded-[0.38em]"
      >
        <i className="bg-bg block h-[0.57em] rounded-[0.1em]" />
        <i className="bg-bg block h-[0.57em] rounded-[0.1em]" />
      </span>
      {!markOnly && <span lang="en">Max Cinema</span>}
    </span>
  );
}
