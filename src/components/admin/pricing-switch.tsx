"use client";
import type { ComponentProps } from "react";
import { cx } from "./ui";

/** A two-state toggle: a lamp that is lit (ink) or off (paper). */
export function Switch({
  checked,
  label,
  className,
  ...p
}: Omit<ComponentProps<"button">, "onChange"> & { checked: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cx(
        "group relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-45",
        checked ? "border-ink bg-ink" : "border-rule-strong bg-paper hover:border-ink-3",
        className,
      )}
      {...p}
    >
      <span
        aria-hidden
        className={cx(
          "absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ease-[var(--ease-out)] group-active:scale-90",
          checked ? "bg-paper left-[19px]" : "bg-ink-3 left-[3px]",
        )}
      />
    </button>
  );
}
