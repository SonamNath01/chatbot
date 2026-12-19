import { cn } from "./cn";

export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "animate-shimmer block rounded-xs bg-[linear-gradient(90deg,var(--color-bg-1)_0%,var(--color-bg-2)_50%,var(--color-bg-1)_100%)] bg-[length:200%_100%]",
        className,
      )}
      style={style}
    />
  );
}
