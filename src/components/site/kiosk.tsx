"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { endKioskSession } from "./actions";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "./icons";

const IDLE_MS = 90_000;
const WARN_S = 15;
const NAMES: Record<Locale, string> = { en: "English", hi: "हिन्दी", gu: "ગુજરાતી" };

const openChat = (ask?: string) =>
  dispatchEvent(
    new CustomEvent("interval:chat", { detail: { open: true, ...(ask ? { ask } : {}) } }),
  );

/** Wipes the chat session so the next guest starts clean, then reloads. */
function reset() {
  for (const store of [localStorage, sessionStorage])
    for (const k of Object.keys(store)) if (k.startsWith("ivl:chat:")) store.removeItem(k);
  endKioskSession().finally(() => location.reload());
}

/** Lobby kiosk: big touch targets, the chat full screen, and an idle reset between guests. */
export function Kiosk({ locale, t }: { locale: Locale; t: SiteMessages["more"]["kiosk"] }) {
  const [left, setLeft] = useState<number | null>(null);
  const last = useRef(0);

  const touch = useCallback(() => {
    last.current = Date.now();
    setLeft(null);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.kiosk = "1";
    last.current = Date.now();
    const evs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    const onAct = () => {
      last.current = Date.now();
      setLeft((l) => (l === null ? l : null));
    };
    evs.forEach((e) => addEventListener(e, onAct, { passive: true, capture: true }));
    const tick = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle < IDLE_MS) return;
      const s = WARN_S - Math.floor((idle - IDLE_MS) / 1000);
      if (s <= 0) reset();
      else setLeft(s);
    }, 1000);
    return () => {
      delete html.dataset.kiosk;
      clearInterval(tick);
      evs.forEach((e) => removeEventListener(e, onAct, { capture: true }));
    };
  }, []);

  return (
    <div className="gutter flex min-h-dvh flex-col justify-center py-12">
      <h1 className="text-[clamp(44px,7vw,96px)] leading-[0.95] font-[760] tracking-[-0.02em] [font-stretch:115%]">
        {t.title}
      </h1>
      <p className="text-fg-2 mt-5 max-w-[30ch] text-[clamp(20px,2.4vw,30px)] leading-snug">
        {t.lead}
      </p>
      <button
        type="button"
        onClick={() => openChat()}
        className="bg-amber text-amber-ink mt-10 inline-flex h-24 items-center gap-4 self-start rounded-full px-12 text-[clamp(24px,2.6vw,34px)] font-[700] transition-transform active:scale-[0.96]"
      >
        <Icon name="chat" className="size-8" />
        {t.start}
      </button>
      <ul className="mt-12 grid gap-4 md:grid-cols-2">
        {t.asks.map((a) => (
          <li key={a}>
            <button
              type="button"
              onClick={() => openChat(a)}
              className="bg-bg-1 rim hover:bg-bg-2 flex min-h-24 w-full items-center justify-between gap-4 rounded-[26px] px-7 py-5 text-start text-[clamp(19px,1.8vw,24px)] font-[620] transition-[background-color,transform] active:scale-[0.98]"
            >
              {a}
              <Icon name="arrow" className="text-fg-3 size-6 shrink-0 rtl:rotate-180" />
            </button>
          </li>
        ))}
      </ul>
      <nav aria-label={t.language} className="mt-12 flex flex-wrap gap-3">
        {(Object.keys(NAMES) as Locale[]).map((l) => (
          <a
            key={l}
            href={`/${l}/kiosk`}
            lang={l}
            aria-current={l === locale ? "true" : undefined}
            className="bg-fg/8 aria-[current]:bg-fg aria-[current]:text-bg inline-flex h-16 items-center rounded-full px-8 text-[21px] font-[640] transition-transform active:scale-95"
          >
            {NAMES[l]}
          </a>
        ))}
      </nav>
      {left !== null && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="k-still"
          className="fixed inset-0 z-[200] grid place-items-center bg-black/80 p-6 backdrop-blur-sm"
        >
          <div className="bg-bg-1 rim w-full max-w-xl rounded-[30px] p-10 text-center">
            <h2 id="k-still" className="text-[40px] font-[720]">
              {t.still}
            </h2>
            <p aria-live="polite" className="text-fg-2 mt-3 text-[22px] tabular-nums">
              {t.resetIn.replace("{s}", String(left))}
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                onClick={touch}
                className="bg-fg text-bg h-20 rounded-full text-[22px] font-[680] active:scale-95"
              >
                {t.stay}
              </button>
              <button
                type="button"
                onClick={reset}
                className="bg-fg/8 h-20 rounded-full text-[22px] font-[640] active:scale-95"
              >
                {t.reset}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
