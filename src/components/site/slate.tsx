import { cn } from "@/components/ui/cn";

/** Scene slate above each home section: `SC 02 — Coming soon`. */
export function Slate({ n, label, dark }: { n: number; label: string; dark?: boolean }) {
  return (
    <p className={cn("micro flex items-center gap-3", dark ? "text-house-ink-3" : "text-ink-3")}>
      <span
        aria-hidden
        className={cn(
          "tabular flex h-5 items-center gap-1.5 border px-1.5",
          dark ? "border-house-3 text-house-ink" : "border-ink text-ink",
        )}
      >
        <span className="bg-exit block h-2.5 w-[3px] -skew-x-12" />
        SC {String(n).padStart(2, "0")}
      </span>
      <span aria-hidden className={cn("h-px w-8", dark ? "bg-house-3" : "bg-rule-strong")} />
      {label}
    </p>
  );
}
