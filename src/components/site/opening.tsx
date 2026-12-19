"use client";
import { useEffect, useRef, useState } from "react";
import type { SiteMessages } from "@/messages/site";

export const OPENING_SCRIPT = `try{var d=document.documentElement;if(localStorage.getItem('ivl:motion')==='reduced')d.dataset.motion='reduced';if(sessionStorage.getItem('interval:opened')||d.dataset.motion||matchMedia('(prefers-reduced-motion: reduce)').matches||/^\\/[a-z]{2}\\/(book|bookings|pay)(\\/|$)/.test(location.pathname))d.dataset.opened='1';else d.dataset.opening='playing'}catch(e){}`;

const SPECKS = [
  [12, 18, 1.2],
  [78, 9, 0.8],
  [33, 71, 1.6],
  [88, 62, 1],
  [56, 34, 0.7],
  [21, 88, 1.1],
  [67, 83, 0.9],
  [45, 12, 1.3],
  [92, 27, 0.6],
  [6, 52, 0.9],
];
const WORD = ["I", "n", "t", "e", "r", "|", "v", "a", "l"];

export function Opening({ t }: { t: SiteMessages["opening"] }) {
  const [gone, setGone] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (html.dataset.opened) return;
    sessionStorage.setItem("interval:opened", "1");
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      delete html.dataset.opening;
      html.dataset.opened = "1";
      window.dispatchEvent(new Event("interval:opened"));
      setGone(true);
    };
    const skip = () => {
      ref.current?.classList.add("op-skip");
      setTimeout(finish, 200);
    };
    const end = setTimeout(finish, 2800);
    window.addEventListener("keydown", skip, { once: true });
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("wheel", skip, { once: true, passive: true });
    return () => {
      clearTimeout(end);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("wheel", skip);
    };
  }, []);

  if (gone) return null;
  return (
    <div
      ref={ref}
      className="op bg-house text-house-ink fixed inset-0 z-[95] overflow-hidden"
      aria-hidden
      data-opening
    >
      <svg
        className="op-grain text-house-ink/40 pointer-events-none absolute -inset-[10%] h-[120%] w-[120%]"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {SPECKS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r * 0.25} fill="currentColor" />
        ))}
        <path d="M23 0v100M71 0v100" stroke="currentColor" strokeWidth="0.08" />
      </svg>

      <div className="op-leader absolute inset-0 grid place-items-center">
        <span className="bg-house-ink/25 absolute inset-x-0 top-1/2 h-px" />
        <span className="bg-house-ink/25 absolute inset-y-0 left-1/2 w-px" />
        <svg viewBox="0 0 200 200" className="relative size-[min(68vw,340px)]">
          <circle
            cx="100"
            cy="100"
            r="46"
            fill="none"
            stroke="#1a1917"
            strokeWidth="92"
            className="op-sweep"
            transform="rotate(-90 100 100)"
          />
          <circle
            cx="100"
            cy="100"
            r="92"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.7"
          />
          <circle
            cx="100"
            cy="100"
            r="78"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.6"
            opacity="0.5"
          />
        </svg>
        {["3", "2", "1"].map((n, i) => (
          <span
            key={n}
            className="op-num font-display absolute text-[min(40vw,200px)] leading-none"
            style={{ animationDelay: `${600 + i * 400}ms` }}
          >
            {n}
          </span>
        ))}
        <span className="micro text-house-ink-3 absolute top-6 left-5 md:left-10">
          Reel 1 · Leader
        </span>
        <span className="micro text-house-ink-3 absolute right-5 bottom-6 md:right-10">
          {t.skip} ↵
        </span>
      </div>

      <div className="op-screen bg-paper text-ink absolute inset-0 flex flex-col items-center justify-center">
        <span className="op-fade-in micro text-ink-3">{t.presents}</span>
        <span className="font-display my-5 [font-family:var(--font-latin-display),serif] text-[clamp(56px,11vw,120px)] leading-none italic">
          {WORD.map((ch, i) =>
            ch === "|" ? (
              <span
                key={i}
                className="op-letter bg-exit mx-[0.07em] h-[0.62em] w-[0.075em]"
                style={{ animationDelay: `${1950 + i * 45}ms` }}
              />
            ) : (
              <span key={i} className="op-letter" style={{ animationDelay: `${1950 + i * 45}ms` }}>
                {ch}
              </span>
            ),
          )}
        </span>
        <span className="op-fade-in micro text-ink-3">{t.tagline}</span>
      </div>
    </div>
  );
}
