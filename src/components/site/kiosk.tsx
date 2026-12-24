"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { endKioskSession } from "./actions";
import { Maxi } from "@/components/chat/mascot";
import { Aisle } from "@/components/ui/aisle";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "./icons";
import "@/components/chat/chat.css";

const STUB =
  "[mask:radial-gradient(11px_at_0_50%,#0000_96%,#000)_left/51%_100%_no-repeat,radial-gradient(11px_at_100%_50%,#0000_96%,#000)_right/51%_100%_no-repeat]";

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
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#070605]">
      <nav aria-label={t.language} className="gutter flex justify-end gap-2 pt-6">
        {(Object.keys(NAMES) as Locale[]).map((l) => (
          <a
            key={l}
            href={`/${l}/kiosk`}
            lang={l}
            aria-current={l === locale ? "true" : undefined}
            className="text-fg-2 aria-[current]:border-amber aria-[current]:text-fg relative z-10 inline-flex h-18 items-center border-b-4 border-transparent px-[clamp(14px,2vw,28px)] text-[clamp(19px,1.8vw,26px)] font-[640]"
          >
            {NAMES[l]}
          </a>
        ))}
      </nav>
      <div className="gutter group relative grid flex-1 content-center items-center gap-x-[6vw] gap-y-8 py-8 landscape:grid-cols-[1fr_auto]">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-[20%] -z-10 bg-[radial-gradient(closest-side,rgb(243_182_91/0.34),rgb(243_182_91/0.1)_45%,transparent)] transition-opacity duration-500 group-active:opacity-60 portrait:bottom-[25%] portrait:left-[-40%] landscape:left-[25%]"
        />
        <Maxi
          mood="wave"
          className="h-auto w-[min(72vw,38vh)] landscape:order-2 landscape:w-[min(38vw,62vh)]"
        />
        <div>
          <h1 className="font-display unsqueeze text-[clamp(56px,9.5vw,184px)] leading-[0.94] portrait:text-[14vw]">
            {t.title}
          </h1>
          <p className="text-fg mt-6 max-w-[26ch] text-[clamp(22px,2.3vw,40px)] leading-snug sm:portrait:text-[3.7vw]">
            {t.lead}
          </p>
          <button
            type="button"
            onClick={() => openChat()}
            className="bg-fg text-bg mt-10 inline-flex min-h-24 items-center rounded-full px-[clamp(36px,4vw,72px)] text-[clamp(26px,2.5vw,44px)] font-[700] transition-transform after:absolute after:inset-0 active:scale-[0.97] sm:portrait:min-h-36 sm:portrait:px-20 sm:portrait:text-[4.2vw] landscape:min-h-[clamp(88px,11vh,128px)]"
          >
            {t.start}
          </button>
        </div>
      </div>
      <ul className="gutter grid grid-cols-2 gap-[3px] pb-[max(28px,env(safe-area-inset-bottom))] landscape:grid-cols-4">
        {t.asks.map((a) => (
          <li key={a}>
            <button
              type="button"
              onClick={() => openChat(a)}
              className={`bg-bg-2 text-fg active:bg-fg active:text-bg flex h-full min-h-32 w-full items-center justify-between gap-4 rounded-[4px] px-[clamp(24px,2.2vw,44px)] py-5 text-start text-[clamp(19px,1.7vw,30px)] leading-snug font-[620] transition-colors sm:portrait:min-h-44 sm:portrait:text-[2.9vw] ${STUB}`}
            >
              {a}
              <Icon name="arrow" className="size-7 shrink-0 max-sm:hidden rtl:rotate-180" />
            </button>
          </li>
        ))}
      </ul>
      {left !== null && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="k-still"
          className="fixed inset-0 z-[200] grid place-items-center bg-[#070605] p-8 text-center"
        >
          <div className="grid w-full max-w-3xl justify-items-center">
            <Maxi mood="think" className="h-auto w-[min(40vw,26vh)]" />
            <h2 id="k-still" className="font-display mt-8 text-[clamp(40px,6vw,88px)] leading-none">
              {t.still}
            </h2>
            <p aria-live="polite" className="text-fg-2 mt-5 text-[clamp(21px,2vw,30px)]">
              {t.resetIn.replace("{s}", String(left))}
            </p>
            <Aisle total={WARN_S} at={left} label={t.still} className="mt-6 sm:scale-150" />
            <div className="mt-12 grid w-full gap-4 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                onClick={touch}
                className="bg-fg text-bg min-h-24 rounded-full px-6 text-[clamp(23px,2vw,32px)] font-[680] active:scale-[0.97]"
              >
                {t.stay}
              </button>
              <button
                type="button"
                onClick={reset}
                className="border-line-2 min-h-24 rounded-full border-2 px-6 text-[clamp(23px,2vw,32px)] font-[640] active:scale-[0.97]"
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
