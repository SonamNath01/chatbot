import { cn } from "./cn";

/** A cinema seat from behind. Fills with the current colour; `lit` marks a chosen one. */
export function SeatGlyph({ lit, className }: { lit?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-6", lit && "text-amber", className)}>
      <path
        fill="currentColor"
        d="M7.5 3h9A2.5 2.5 0 0 1 19 5.5V13H5V5.5A2.5 2.5 0 0 1 7.5 3ZM2.8 9.5c.7 0 1.2.500 1.2 1.2V15h16v-4.3a1.2 1.2 0 0 1 2.4 0V19a1.5 1.5 0 0 1-1.5 1.5H3.1A1.5 1.5 0 0 1 1.6 19v-8.3c0-.7.5-1.2 1.2-1.2Z"
      />
    </svg>
  );
}
