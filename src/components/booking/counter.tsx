"use client";
import { cn } from "@/components/ui/cn";

export function Counter({
  value,
  onChange,
  min = 0,
  max = 10,
  less,
  more,
  label,
  children,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  less: string;
  more: string;
  label: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("bk-count", className)}>
      <button
        type="button"
        aria-label={less}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      <output aria-live="polite" className="bk-num">
        {children ?? value}
      </output>
      <button
        type="button"
        aria-label={more}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
