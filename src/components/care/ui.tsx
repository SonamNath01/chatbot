"use client";
import { useId } from "react";
import { cn } from "@/components/ui/cn";
import { solveChallenge } from "@/lib/pow-client";

/** fetch that answers the proxy's proof-of-work challenge (428) itself, for pages without HumanCheck. */
export async function humanFetch(url: string, init: RequestInit) {
  const res = await fetch(url, init);
  if (res.status !== 428) return res;
  const j = await res
    .clone()
    .json()
    .catch(() => null);
  if (j?.error?.code !== "CHALLENGE" || !j.error.challenge) return res;
  const headers = new Headers(init.headers);
  headers.set("x-human-proof", await solveChallenge(j.error.challenge));
  return fetch(url, { ...init, headers });
}

export async function postJson<T>(
  url: string,
  body: unknown,
): Promise<{ ok: true; data: T } | { ok: false; status: number; code: string }> {
  try {
    const r = await humanFetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, status: r.status, code: j?.error?.code ?? "ERROR" };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, status: 0, code: "NETWORK" };
  }
}

export function Card({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={cn(
        "border-t border-[var(--color-line)] pt-8 first:border-t-0 first:pt-0",
        className,
      )}
    />
  );
}

export function TextArea({
  label,
  hint,
  error,
  className,
  ...rest
}: {
  label: string;
  hint?: string;
  error?: string | null;
} & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-fg-2 text-[14px] font-[560]">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-e` : hint ? `${id}-h` : undefined}
        className={cn(
          "bg-fg/6 focus:bg-fg/10 placeholder:text-fg-3 min-h-32 w-full resize-y rounded-[14px] px-4 py-3 text-[16px] leading-relaxed transition-[box-shadow,background-color] duration-200 outline-none",
          error
            ? "shadow-[inset_0_0_0_1.5px_var(--color-coral)]"
            : "rim focus:shadow-[inset_0_0_0_1.5px_var(--color-fg)]",
        )}
        {...rest}
      />
      {error ? (
        <p id={`${id}-e`} role="alert" className="text-coral text-sm">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-h`} className="text-fg-3 text-sm">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Pill switch with a real checkbox underneath, so it works with keyboards and screen readers. */
export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex shrink-0",
        disabled ? "cursor-not-allowed" : "cursor-pointer",
      )}
    >
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        className="peer absolute inset-0 opacity-0"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className={cn(
          "peer-focus-visible:outline-fg flex h-7 w-12 items-center rounded-full p-0.5 transition-colors duration-300 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2",
          checked ? "bg-amber" : "bg-fg/16",
          disabled && "opacity-60",
        )}
      >
        <span
          className={cn(
            "block size-6 rounded-full shadow-sm transition-transform duration-300 ease-[var(--ease-out)]",
            checked ? "bg-amber-ink translate-x-5" : "bg-fg",
          )}
        />
      </span>
    </label>
  );
}

export function Alert({
  tone = "error",
  children,
}: {
  tone?: "error" | "ok";
  children: React.ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-[14px] px-4 py-3 text-[14.5px]",
        tone === "error" ? "bg-coral/12 text-coral" : "bg-sage/12 text-sage",
      )}
    >
      {children}
    </p>
  );
}

export const dateIN = (iso: string, locale: string, time = false) =>
  new Intl.DateTimeFormat(locale === "en" ? "en-IN" : `${locale}-IN`, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(time ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));

export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? `{${k}}`));
