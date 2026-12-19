"use client";
import { useState } from "react";
import { Icon } from "./icons";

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
      className="bg-fg/8 hover:bg-fg/14 inline-flex h-11 items-center gap-3 rounded-full pr-1.5 pl-4 transition-[background-color,transform] active:scale-95"
    >
      <span className="text-[15px] font-[650] tracking-[0.06em]">{code}</span>
      <span
        aria-live="polite"
        className="bg-fg text-bg inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-[620]"
      >
        {done && <Icon name="check" className="size-3.5" />}
        {done ? copied : copy}
      </span>
    </button>
  );
}
