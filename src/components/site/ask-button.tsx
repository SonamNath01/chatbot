"use client";

/**
 * Fires `interval:ask` ({ text }) on window. A listener that handles it should call
 * preventDefault(); if nobody does, it falls back to the chat widget's `interval:chat` event.
 */
export function ask(text: string) {
  const handled = !window.dispatchEvent(
    new CustomEvent("interval:ask", { detail: { text }, cancelable: true }),
  );
  if (!handled) window.dispatchEvent(new CustomEvent("interval:chat", { detail: { ask: text } }));
}

export function AskButton({
  text,
  children,
  className,
}: {
  text?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() =>
        text
          ? ask(text)
          : window.dispatchEvent(new CustomEvent("interval:chat", { detail: { open: true } }))
      }
      className={className}
    >
      {children}
    </button>
  );
}
