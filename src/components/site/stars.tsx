/** Read-only star rating, 0–5 in halves. */
export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={`inline-flex gap-0.5 ${className ?? ""}`}
      aria-label={`${value.toFixed(1)} / 5`}
      role="img"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" className="size-4" aria-hidden>
          <defs>
            <linearGradient id={`s${n}-${Math.round(value * 2)}`}>
              <stop
                offset={`${Math.max(0, Math.min(1, value - n + 1)) * 100}%`}
                stopColor="var(--color-amber)"
              />
              <stop offset="0" stopColor="rgb(244 241 234 / 0.18)" />
            </linearGradient>
          </defs>
          <path
            d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z"
            fill={`url(#s${n}-${Math.round(value * 2)})`}
          />
        </svg>
      ))}
    </span>
  );
}
