import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = clsx;

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 border-b border-rule pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="micro text-ink-3">{eyebrow}</p>}
        <h1 className="mt-2 font-display text-[2.5rem] leading-none tracking-[-0.01em] md:text-[3.25rem]">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-[15px] text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, meta, actions, children, className, bodyClassName, id }: { title?: ReactNode; meta?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; id?: string }) {
  return (
    <section id={id} className={cx("min-w-0 border border-rule bg-paper", className)} aria-labelledby={id && title ? `${id}-title` : undefined}>
      {(title || actions) && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-rule px-4 py-2.5">
          <div className="flex min-w-0 items-baseline gap-3">
            {title && (
              <h2 id={id ? `${id}-title` : undefined} className="truncate text-[15px] font-semibold">
                {title}
              </h2>
            )}
            {meta && <span className="micro truncate text-ink-3">{meta}</span>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={cx("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

type BtnVariant = "primary" | "accent" | "ghost" | "outline" | "danger";
const btnBase =
  "inline-flex min-h-10 items-center justify-center gap-2 px-4 text-[14px] font-medium whitespace-nowrap transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 rounded-xs";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-ink text-paper hover:bg-ink-2",
  accent: "bg-exit text-white hover:bg-exit-ink",
  ghost: "text-ink hover:bg-paper-3",
  outline: "border border-rule-strong bg-paper text-ink hover:border-ink",
  danger: "border border-exit/40 bg-paper text-exit-ink hover:bg-exit-wash",
};
export function btnClass(variant: BtnVariant = "outline", size: "sm" | "md" = "md") {
  return cx(btnBase, btnVariants[variant], size === "sm" && "min-h-8 px-3 text-[13px]");
}
export function Btn({ variant = "outline", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <button type="button" className={cx(btnClass(variant, size), className)} {...p} />;
}
export function BtnLink({ variant = "outline", size = "md", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <Link className={cx(btnClass(variant, size), className)} {...p} />;
}

export const inputClass =
  "w-full min-h-10 rounded-xs border border-rule-strong bg-paper px-3 text-[14px] text-ink placeholder:text-ink-3 transition-colors hover:border-ink-3 focus:border-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink aria-[invalid=true]:border-exit";

export function Field({ label, hint, error, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="micro text-ink-2">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] text-exit-ink">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input(p: ComponentProps<"input">) {
  return <input {...p} className={cx(inputClass, p.className)} />;
}
export function Textarea(p: ComponentProps<"textarea">) {
  return <textarea {...p} className={cx(inputClass, "min-h-24 py-2 leading-relaxed", p.className)} />;
}
export function Select(p: ComponentProps<"select">) {
  return <select {...p} className={cx(inputClass, "appearance-none bg-[length:10px] bg-[right_12px_center] bg-no-repeat pr-8", p.className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23111110' stroke-width='1.4'/%3E%3C/svg%3E\")", ...p.style }} />;
}
export function Checkbox({ label, ...p }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
      <input type="checkbox" {...p} className="size-4 accent-ink" />
      {label}
    </label>
  );
}

const TONES = {
  neutral: "border-rule-strong text-ink-2",
  ink: "border-ink bg-ink text-paper",
  go: "border-go/40 text-go",
  caution: "border-caution/40 text-caution",
  exit: "border-exit/40 text-exit-ink",
} as const;
export type Tone = keyof typeof TONES;
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-xs border px-2 text-[12.5px] font-medium", TONES[tone], className)}>{children}</span>;
}

export const BOOKING_TONE: Record<string, Tone> = { paid: "go", checked_in: "ink", pending: "caution", cancelled: "exit", refunded: "neutral", expired: "neutral", failed: "exit" };
export const BOOKING_LABEL: Record<string, string> = { paid: "Paid", checked_in: "Checked in", pending: "Pending", cancelled: "Cancelled", refunded: "Refunded", expired: "Expired", failed: "Failed" };

export function Stat({ label, value, delta, foot, className }: { label: ReactNode; value: ReactNode; delta?: number | null; foot?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-2", className)}>
      <span className="micro text-ink-3">{label}</span>
      <span className="font-mono text-[28px] leading-none tracking-[-0.02em] tabular-nums md:text-[32px]">{value}</span>
      <span className="flex items-center gap-2 text-[12px] text-ink-3">
        {delta != null && Number.isFinite(delta) && <Delta value={delta} />}
        {foot}
      </span>
    </div>
  );
}

export function Delta({ value, invert }: { value: number; invert?: boolean }) {
  const up = value >= 0;
  const good = invert ? !up : up;
  const pct = Math.abs(value * 100);
  return (
    <span className={cx("inline-flex items-center gap-1 font-mono tabular-nums", good ? "text-go" : "text-exit-ink")}>
      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden>
        <path d={up ? "M4 1l3 5H1z" : "M4 7L1 2h6z"} fill="currentColor" />
      </svg>
      <span className="sr-only">{up ? "up" : "down"}</span>
      {pct >= 100 ? pct.toFixed(0) : pct.toFixed(1)}%
    </span>
  );
}

export function EmptyState({ title, body, action, art = "reel" }: { title: string; body?: ReactNode; action?: ReactNode; art?: "reel" | "stub" | "inbox" | "screen" }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <EmptyArt kind={art} />
      <p className="font-display text-[26px] leading-tight">{title}</p>
      {body && <p className="max-w-sm text-[14px] text-ink-3">{body}</p>}
      {action}
    </div>
  );
}

function EmptyArt({ kind }: { kind: "reel" | "stub" | "inbox" | "screen" }) {
  const common = { width: 88, height: 56, viewBox: "0 0 88 56", fill: "none", stroke: "#F4F1EA", strokeWidth: 1.2, "aria-hidden": true } as const;
  if (kind === "stub")
    return (
      <svg {...common}>
        <path d="M8 10h50v8a4 4 0 000 8v20H8V26a4 4 0 000-8z" />
        <path d="M58 10h22v36H58" />
        <path d="M58 14v4M58 22v4M58 30v4M58 38v4" strokeDasharray="2 3" />
        <path d="M16 20h28M16 28h18M16 36h22" stroke="rgba(244,241,234,0.22)" />
      </svg>
    );
  if (kind === "inbox")
    return (
      <svg {...common}>
        <rect x="14" y="10" width="60" height="36" />
        <path d="M14 32h16l4 6h20l4-6h16" />
        <circle cx="66" cy="12" r="5" fill="#F3B65B" stroke="none" />
      </svg>
    );
  if (kind === "screen")
    return (
      <svg {...common}>
        <path d="M10 12q34-8 68 0" />
        {[0, 1, 2].map((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => <rect key={`${r}-${c}`} x={18 + c * 8} y={24 + r * 8} width="5" height="5" stroke="rgba(244,241,234,0.22)" />))}
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="28" cy="28" r="18" />
      <circle cx="28" cy="28" r="3" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle key={a} cx={(28 + 10 * Math.cos((a * Math.PI) / 180)).toFixed(2)} cy={(28 + 10 * Math.sin((a * Math.PI) / 180)).toFixed(2)} r="3.2" />
      ))}
      <path d="M46 28h36" stroke="rgba(244,241,234,0.22)" />
      <path d="M46 24h36M46 32h36" stroke="rgba(244,241,234,0.22)" strokeDasharray="2 4" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("animate-pulse rounded-xs bg-paper-2", className)} />;
}

export function Denied({ what }: { what: string }) {
  return (
    <div className="border border-rule">
      <EmptyState art="stub" title="Not on your ticket." body={`Your role can't open ${what}. Ask a super admin if you need access.`} action={<BtnLink href="/admin">Back to dashboard</BtnLink>} />
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("relative -mx-4 overflow-x-auto", className)}>
      <table className="w-full min-w-[640px] border-collapse text-[14px] [&_td]:border-t [&_td]:border-rule [&_td]:px-4 [&_td]:py-2.5 [&_th]:px-4 [&_th]:pb-2.5 [&_th]:text-left [&_th]:text-[12.5px] [&_th]:font-medium [&_th]:font-normal [&_th]:text-ink-3 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-paper-2">
        {children}
      </table>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-xs border border-rule-strong px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{children}</kbd>;
}
