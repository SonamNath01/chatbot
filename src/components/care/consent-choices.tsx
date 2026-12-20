"use client";
import { cn } from "@/components/ui/cn";
import { OPTIONAL_PURPOSES, type Purpose } from "@/lib/care/rules";
import type { CareMessages } from "@/messages/care";
import { Toggle } from "./ui";

export type OptionalChoices = Record<Exclude<Purpose, "booking">, boolean>;
export const noneChosen = (): OptionalChoices =>
  Object.fromEntries(OPTIONAL_PURPOSES.map((p) => [p, false])) as OptionalChoices;
export const fromServer = (c: Record<string, boolean | null> | undefined): OptionalChoices =>
  Object.fromEntries(OPTIONAL_PURPOSES.map((p) => [p, c?.[p] === true])) as OptionalChoices;

/** One row per purpose. Booking is a legitimate use and always on; nothing optional starts ticked. */
export function ConsentChoices({
  purposes,
  needed,
  value,
  onChange,
  compact,
}: {
  purposes: CareMessages["purposes"];
  needed: string;
  value: OptionalChoices;
  onChange: (v: OptionalChoices) => void;
  compact?: boolean;
}) {
  return (
    <ul className="flex flex-col">
      <li
        className={cn(
          "flex items-center justify-between gap-4 shadow-[0_1px_0_var(--color-line)]",
          compact ? "py-2.5" : "py-3.5",
        )}
      >
        <span className="min-w-0">
          <span className={cn("block font-[620]", compact ? "text-[14.5px]" : "text-[15.5px]")}>
            {purposes.booking.title}
          </span>
          {!compact && <span className="text-fg-3 block text-[14px]">{purposes.booking.body}</span>}
        </span>
        <span className="text-fg-3 shrink-0 text-[13.5px] font-[600]">{needed}</span>
      </li>
      {OPTIONAL_PURPOSES.map((p) => (
        <li
          key={p}
          className={cn(
            "flex items-center justify-between gap-4 shadow-[0_1px_0_var(--color-line)] last:shadow-none",
            compact ? "py-2.5" : "py-3.5",
          )}
        >
          <span className="min-w-0">
            <span className={cn("block font-[620]", compact ? "text-[14.5px]" : "text-[15.5px]")}>
              {purposes[p].title}
            </span>
            <span className={cn("text-fg-3 block", compact ? "text-[13px]" : "text-[14px]")}>
              {purposes[p].body}
            </span>
          </span>
          <Toggle
            label={purposes[p].title}
            checked={value[p]}
            onChange={(v) => onChange({ ...value, [p]: v })}
          />
        </li>
      ))}
    </ul>
  );
}
