"use client";
import { useState } from "react";

export function CopyCode({ code, copy, copied }: { code: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard?.writeText(code).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
      className="group border-ink hover:bg-ink hover:text-paper inline-flex h-10 items-center gap-3 rounded-xs border border-dashed pr-1 pl-3 transition-colors"
    >
      <span className="font-mono text-[15px] tracking-[0.12em]">{code}</span>
      <span
        aria-live="polite"
        className="micro bg-ink text-paper group-hover:bg-paper group-hover:text-ink rounded-xs px-2 py-1 transition-colors"
      >
        {done ? copied : copy}
      </span>
    </button>
  );
}
