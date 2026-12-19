import { cn } from "./cn";

const ART = {
  projector: (
    <g fill="none" stroke="currentColor" strokeWidth="1.25">
      <rect x="18" y="38" width="44" height="26" />
      <circle cx="30" cy="30" r="9" />
      <circle cx="52" cy="28" r="11" />
      <path d="M62 46l38-16v40L62 56" strokeDasharray="2 3" />
      <path d="M26 64l-6 14M54 64l6 14" />
    </g>
  ),
  ticket: (
    <g fill="none" stroke="currentColor" strokeWidth="1.25">
      <path d="M14 30h80v12a6 6 0 0 0 0 12v12H14V54a6 6 0 0 0 0-12z" />
      <path d="M70 30v36" strokeDasharray="2 3" />
      <path d="M24 42h34M24 50h22" />
    </g>
  ),
  seats: (
    <g fill="none" stroke="currentColor" strokeWidth="1.25">
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${16 + i * 22} 58v-14a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v14z`} />
      ))}
      <path d="M10 64h92" />
      <path d="M22 26q34-14 68 0" />
    </g>
  ),
  reel: (
    <g fill="none" stroke="currentColor" strokeWidth="1.25">
      <circle cx="56" cy="48" r="28" />
      <circle cx="56" cy="48" r="4" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle key={a} cx={56 + 15 * Math.cos((a * Math.PI) / 180)} cy={48 + 15 * Math.sin((a * Math.PI) / 180)} r="5" />
      ))}
    </g>
  ),
};

export function EmptyState({ art = "projector", title, body, action, className }: { art?: keyof typeof ART; title: string; body?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-16 text-center", className)}>
      <svg viewBox="0 0 112 96" className="h-24 w-28 text-ink-3 house:text-house-ink-3" aria-hidden>
        {ART[art]}
      </svg>
      <p className="mt-6 font-display text-title">{title}</p>
      {body && <p className="mt-2 max-w-sm text-ink-3 house:text-house-ink-3">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
