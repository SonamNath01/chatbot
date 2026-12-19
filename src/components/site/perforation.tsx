import { cn } from "@/components/ui/cn";

export function Perforation({ className, flip }: { className?: string; flip?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn("h-2 w-full", className)}
      style={{
        background: `radial-gradient(circle at 8px ${flip ? "100%" : "0"}, currentColor 3.5px, transparent 4px) repeat-x 0 0 / 16px 100%`,
      }}
    />
  );
}
