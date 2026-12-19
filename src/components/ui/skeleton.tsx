import { cn } from "./cn";

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-xs bg-paper-2 house:bg-house-2", className)} style={style} />;
}
