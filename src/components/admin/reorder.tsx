"use client";
import { useState, type ReactNode } from "react";
import { cx } from "./ui";

export const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
};

/** A list reordered by dragging the handle, or by focusing it and pressing the arrow keys. */
export function ReorderList<T>({
  items,
  keyOf,
  labelOf,
  onReorder,
  disabled,
  children,
}: {
  items: T[];
  keyOf: (t: T) => string;
  labelOf: (t: T) => string;
  onReorder: (next: T[]) => void;
  disabled?: boolean;
  children: (t: T, i: number) => ReactNode;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return (
    <ol className="flex flex-col">
      {items.map((t, i) => (
        <li
          key={keyOf(t)}
          onDragOver={(e) => {
            if (dragging === null) return;
            e.preventDefault();
            setOver(i);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragging !== null && dragging !== i) onReorder(move(items, dragging, i));
            setDragging(null);
            setOver(null);
          }}
          className={cx(
            "border-rule relative flex items-stretch border-b transition-[background-color,opacity] duration-150",
            dragging === i && "opacity-40",
            over === i && dragging !== null && dragging !== i && "bg-paper-2",
          )}
        >
          {over === i && dragging !== null && dragging !== i && (
            <span
              aria-hidden
              className={cx(
                "bg-amber absolute inset-x-0 h-[2px]",
                dragging < i ? "bottom-0" : "top-0",
              )}
            />
          )}
          {!disabled && (
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", keyOf(t));
                setDragging(i);
              }}
              onDragEnd={() => {
                setDragging(null);
                setOver(null);
              }}
              onKeyDown={(e) => {
                const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : -1;
                if (to < 0 || to >= items.length) return;
                e.preventDefault();
                onReorder(move(items, i, to));
                requestAnimationFrame(() =>
                  (
                    document.querySelector(
                      `[data-reorder-handle="${keyOf(t)}"]`,
                    ) as HTMLElement | null
                  )?.focus(),
                );
              }}
              data-reorder-handle={keyOf(t)}
              aria-label={`Move ${labelOf(t)}, position ${i + 1} of ${items.length}. Use arrow keys.`}
              className="text-ink-3 hover:text-ink focus-visible:text-ink grid w-9 shrink-0 cursor-grab place-items-center transition-colors active:cursor-grabbing"
            >
              <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden fill="currentColor">
                {[2, 8, 14].flatMap((y) => [
                  <circle key={`a${y}`} cx="2" cy={y} r="1.4" />,
                  <circle key={`b${y}`} cx="8" cy={y} r="1.4" />,
                ])}
              </svg>
            </button>
          )}
          <div className="min-w-0 flex-1">{children(t, i)}</div>
        </li>
      ))}
    </ol>
  );
}

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;

/** The same content side by side in English, Hindi and Gujarati, as a guest would see it. */
export function TriPreview({
  title,
  body,
  extra,
}: {
  title: Record<"en" | "hi" | "gu", string>;
  body: Record<"en" | "hi" | "gu", string>;
  extra?: ReactNode;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-3" aria-label="Preview in three languages">
      {LANGS.map((l) => {
        const missing = !title[l.id]?.trim() || !body[l.id]?.trim();
        return (
          <article
            key={l.id}
            lang={l.id}
            className="bg-bg-1 rounded-card flex flex-col gap-2 p-4 shadow-[var(--shadow-rim)]"
          >
            <span className="micro text-ink-3 flex items-center justify-between">
              {l.label}
              {missing && <span className="text-caution">Missing, English shown</span>}
            </span>
            <h4 className="text-[15px] leading-snug font-semibold">
              {title[l.id]?.trim() || title.en}
            </h4>
            <p className="text-ink-2 text-[13.5px] leading-relaxed whitespace-pre-wrap">
              {body[l.id]?.trim() || body.en}
            </p>
            {extra}
          </article>
        );
      })}
    </div>
  );
}
