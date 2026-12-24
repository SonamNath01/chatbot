import { cn } from "./cn";

/** Aisle lights: a run of floor lamps that come on as you walk. For steps, progress and waiting. */
export function Aisle({
  total,
  at,
  label,
  className,
}: {
  total: number;
  /** Lamps lit so far, or null while waiting. */
  at: number | null;
  label: string;
  className?: string;
}) {
  return (
    <span
      role={at === null ? "status" : "progressbar"}
      aria-label={label}
      {...(at === null ? {} : { "aria-valuenow": at, "aria-valuemin": 0, "aria-valuemax": total })}
      className={cn("aisle", at === null && "aisle-wait", className)}
    >
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          data-lit={(at !== null && i < at) || undefined}
          style={{ "--i": i } as React.CSSProperties}
        />
      ))}
    </span>
  );
}
