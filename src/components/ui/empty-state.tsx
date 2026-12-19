import { cn } from "./cn";

const ART = {
  projector: (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="22" y="22" width="68" height="44" rx="8" />
      <path d="m50 36 14 8-14 8z" />
      <path d="M40 76h32" />
    </g>
  ),
  ticket: (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 34v-6a4 4 0 0 1 4-4h68a4 4 0 0 1 4 4v6a10 10 0 0 0 0 20v6a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4v-6a10 10 0 0 0 0-20Z" />
      <path d="M68 26v6m0 8v8m0 8v6" />
    </g>
  ),
  seats: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M26 22q30-10 60 0" />
      {[0, 1, 2, 3, 4].map((c) =>
        [0, 1, 2].map((r) => <circle key={`${c}${r}`} cx={32 + c * 12} cy={40 + r * 12} r="3" />),
      )}
    </g>
  ),
  reel: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="52" cy="46" r="22" />
      <path d="m68 62 14 14" />
      <path d="M44 46h16" />
    </g>
  ),
};

export function EmptyState({
  art = "projector",
  title,
  body,
  action,
  className,
}: {
  art?: keyof typeof ART;
  title: string;
  body?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-16 text-center", className)}>
      <span className="bg-fg/6 rim grid size-24 place-items-center rounded-full">
        <svg viewBox="0 0 112 96" className="text-fg-3 h-14 w-16" aria-hidden>
          {ART[art]}
        </svg>
      </span>
      <p className="mt-6 text-[clamp(20px,1.6vw,26px)] leading-tight font-[680] tracking-[-0.02em] [font-stretch:112%]">
        {title}
      </p>
      {body && <p className="text-fg-2 mt-2 max-w-sm">{body}</p>}
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}
