import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = clsx;

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 pb-1 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="micro text-ink-3">{eyebrow}</p>}
        <h1 className="font-display mt-1.5 text-[2rem] leading-[1.02] md:text-[2.625rem]">
          {title}
        </h1>
        {description && <p className="text-ink-2 mt-3 max-w-2xl text-[15px]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  meta,
  actions,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cx("bg-paper-2 min-w-0 overflow-hidden rounded-[18px]", className)}
      aria-labelledby={id && title ? `${id}-title` : undefined}
    >
      {(title || actions) && (
        <div className="flex min-h-14 items-center justify-between gap-3 px-5 pt-3 pb-1">
          <div className="flex min-w-0 items-baseline gap-3">
            {title && (
              <h2
                id={id ? `${id}-title` : undefined}
                className="truncate text-[17px] font-[660] tracking-[-0.01em] [font-stretch:108%]"
              >
                {title}
              </h2>
            )}
            {meta && <span className="micro text-ink-3 truncate">{meta}</span>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={cx("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

type BtnVariant = "primary" | "accent" | "ghost" | "outline" | "danger";
const btnBase =
  "inline-flex min-h-10 items-center justify-center gap-2 px-4.5 text-[14px] font-[600] whitespace-nowrap transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 rounded-full";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-ink text-paper hover:bg-white",
  accent: "bg-exit text-amber-ink hover:bg-[#ffc670]",
  ghost: "text-ink hover:bg-fg/10",
  outline: "bg-fg/8 text-ink hover:bg-fg/14",
  danger: "bg-coral/14 text-coral hover:bg-coral/22",
};
export function btnClass(variant: BtnVariant = "outline", size: "sm" | "md" = "md") {
  return cx(btnBase, btnVariants[variant], size === "sm" && "min-h-8 px-3 text-[13px]");
}
export function Btn({
  variant = "outline",
  size = "md",
  className,
  ...p
}: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <button type="button" className={cx(btnClass(variant, size), className)} {...p} />;
}
export function BtnLink({
  variant = "outline",
  size = "md",
  className,
  ...p
}: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <Link className={cx(btnClass(variant, size), className)} {...p} />;
}

export const inputClass =
  "w-full min-h-10 rounded-[12px] border border-transparent bg-fg/8 px-3.5 text-[14px] text-ink placeholder:text-ink-3 transition-colors hover:bg-fg/11 focus:border-fg/60 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink aria-[invalid=true]:border-coral";

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="micro text-ink-2">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-coral text-[13px]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-ink-3 text-[13px]">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input(p: ComponentProps<"input">) {
  return <input {...p} className={cx(inputClass, p.className)} />;
}
export function Textarea(p: ComponentProps<"textarea">) {
  return (
    <textarea {...p} className={cx(inputClass, "min-h-24 py-2 leading-relaxed", p.className)} />
  );
}
export function Select(p: ComponentProps<"select">) {
  return (
    <select
      {...p}
      className={cx(
        inputClass,
        "appearance-none bg-[length:10px] bg-[right_12px_center] bg-no-repeat pr-8",
        p.className,
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23f4f1ea' stroke-width='1.4'/%3E%3C/svg%3E\")",
        ...p.style,
      }}
    />
  );
}
export function Checkbox({ label, ...p }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
      <input type="checkbox" {...p} className="accent-amber size-4" />
      {label}
    </label>
  );
}

const TONES = {
  neutral: "bg-fg/9 text-ink-2",
  ink: "bg-ink text-paper",
  go: "bg-sage/14 text-sage",
  caution: "bg-amber/14 text-amber",
  exit: "bg-coral/14 text-coral",
} as const;
export type Tone = keyof typeof TONES;
export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-[600]",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const BOOKING_TONE: Record<string, Tone> = {
  paid: "go",
  checked_in: "ink",
  pending: "caution",
  cancelled: "exit",
  refunded: "neutral",
  expired: "neutral",
  failed: "exit",
};
export const BOOKING_LABEL: Record<string, string> = {
  paid: "Paid",
  checked_in: "Checked in",
  pending: "Pending",
  cancelled: "Cancelled",
  refunded: "Refunded",
  expired: "Expired",
  failed: "Failed",
};

export function Stat({
  label,
  value,
  delta,
  foot,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  delta?: number | null;
  foot?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-2", className)}>
      <span className="micro text-ink-3">{label}</span>
      <span className="text-[30px] leading-none font-[720] tracking-[-0.03em] [font-stretch:112%] tabular-nums md:text-[34px]">
        {value}
      </span>
      <span className="text-ink-3 flex items-center gap-2 text-[12px]">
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
    <span
      className={cx(
        "inline-flex items-center gap-1 font-mono tabular-nums",
        good ? "text-go" : "text-coral",
      )}
    >
      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden>
        <path d={up ? "M4 1l3 5H1z" : "M4 7L1 2h6z"} fill="currentColor" />
      </svg>
      <span className="sr-only">{up ? "up" : "down"}</span>
      {pct >= 100 ? pct.toFixed(0) : pct.toFixed(1)}%
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
  art = "reel",
}: {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  art?: "reel" | "stub" | "inbox" | "screen";
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <EmptyArt kind={art} />
      <p className="font-display text-[24px] leading-tight">{title}</p>
      {body && <p className="text-ink-3 max-w-sm text-[14px]">{body}</p>}
      {action}
    </div>
  );
}

function EmptyArt({ kind }: { kind: "reel" | "stub" | "inbox" | "screen" }) {
  const common = {
    width: 88,
    height: 56,
    viewBox: "0 0 88 56",
    fill: "none",
    stroke: "#F4F1EA",
    strokeWidth: 1.2,
    "aria-hidden": true,
  } as const;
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
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3, 4, 5, 6].map((c) => (
            <rect
              key={`${r}-${c}`}
              x={18 + c * 8}
              y={24 + r * 8}
              width="5"
              height="5"
              stroke="rgba(244,241,234,0.22)"
            />
          )),
        )}
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="28" cy="28" r="18" />
      <circle cx="28" cy="28" r="3" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle
          key={a}
          cx={(28 + 10 * Math.cos((a * Math.PI) / 180)).toFixed(2)}
          cy={(28 + 10 * Math.sin((a * Math.PI) / 180)).toFixed(2)}
          r="3.2"
        />
      ))}
      <path d="M46 28h36" stroke="rgba(244,241,234,0.22)" />
      <path d="M46 24h36M46 32h36" stroke="rgba(244,241,234,0.22)" strokeDasharray="2 4" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("bg-paper-2 animate-pulse rounded-[12px]", className)} />;
}

export function Denied({ what }: { what: string }) {
  return (
    <div className="bg-paper-2 rounded-[18px]">
      <EmptyState
        art="stub"
        title="Not on your ticket."
        body={`Your role can't open ${what}. Ask a super admin if you need access.`}
        action={<BtnLink href="/admin">Back to dashboard</BtnLink>}
      />
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("relative -mx-5 overflow-x-auto", className)}>
      <table className="[&_td]:border-rule [&_th]:text-ink-3 [&_tbody_tr:hover]:bg-fg/4 w-full min-w-[640px] border-collapse text-[14px] [&_tbody_tr]:transition-colors [&_td]:border-t [&_td]:px-5 [&_td]:py-3 [&_th]:px-5 [&_th]:pb-2.5 [&_th]:text-left [&_th]:text-[12.5px] [&_th]:font-medium [&_th]:font-normal">
        {children}
      </table>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="bg-fg/10 text-ink-2 rounded-[6px] px-1.5 py-0.5 text-[12px]">{children}</kbd>
  );
}
