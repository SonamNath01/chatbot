"use client";
import { useState } from "react";
import { Icon } from "./icons";

/** The half of the ticket you keep: press it and it tears off with the code copied. */
export function CouponCode({
  code,
  copy,
  copied,
  note,
}: {
  code: string;
  copy: string;
  copied: string;
  note?: string;
}) {
  const [torn, setTorn] = useState(false);
  return (
    <button
      type="button"
      data-torn={torn || undefined}
      onClick={async () => {
        await navigator.clipboard?.writeText(code).catch(() => {});
        setTorn(true);
        setTimeout(() => setTorn(false), 2200);
      }}
      className="coupon-keep"
    >
      <span className="min-w-0">
        <span className="block text-[clamp(20px,1.55vw,28px)] leading-none font-[760] tracking-[-0.01em] [font-stretch:108%]">
          {code}
        </span>
        {note && <span className="mt-2 block text-[13.5px] leading-snug font-[560]">{note}</span>}
      </span>
      <span
        aria-live="polite"
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#17130c] px-4 py-2 text-[14px] font-[640] text-[#f4f1ea]"
      >
        {torn && <Icon name="check" className="size-4" />}
        {torn ? copied : copy}
      </span>
    </button>
  );
}
