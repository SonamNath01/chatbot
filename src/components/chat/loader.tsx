"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { Locale } from "@/lib/i18n/config";
import type { ChatMessages } from "@/messages/chat";
import { StubIcon } from "./icons";

type AppProps = { locale: Locale; t: ChatMessages; startOpen: boolean; pendingAsk: string | null };

/**
 * Paints a zero-JS-cost launcher immediately and loads the full chat bundle when the browser is
 * idle (or on first interaction), so the widget never competes with the page's LCP.
 */
export function ChatLoader({ locale, t }: { locale: Locale; t: ChatMessages }) {
  const [App, setApp] = useState<ComponentType<AppProps> | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const loading = useRef(false);
  const wantOpen = useRef(false);

  const load = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    import("./chat-app").then((m) => {
      setStartOpen(wantOpen.current || sessionStorage.getItem("ivl:chat:open") === "1");
      setApp(() => m.default);
    });
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem("ivl:chat:open") === "1") {
      load();
      return;
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const kick = () => (w.requestIdleCallback ? w.requestIdleCallback(load, { timeout: 4000 }) : setTimeout(load, 2500));
    if (document.readyState === "complete") kick();
    else window.addEventListener("load", kick, { once: true });
    const early = (e: Event) => {
      const d = (e as CustomEvent<{ open?: boolean; ask?: string }>).detail ?? {};
      if (d.open === false) return;
      wantOpen.current = true;
      if (d.ask) setPendingAsk(d.ask);
      load();
    };
    window.addEventListener("interval:chat", early);
    return () => {
      window.removeEventListener("load", kick);
      window.removeEventListener("interval:chat", early);
    };
  }, [load]);

  if (App) return <App locale={locale} t={t} startOpen={startOpen} pendingAsk={pendingAsk} />;
  return (
    <button
      type="button"
      aria-label={t.launcher}
      aria-haspopup="dialog"
      onPointerEnter={load}
      onFocus={load}
      onClick={() => {
        wantOpen.current = true;
        if (App) setStartOpen(true);
        load();
      }}
      className="fixed right-5 bottom-5 z-[60] grid h-[60px] w-[60px] place-items-center rounded-full bg-ink text-paper shadow-float sm:right-6 sm:bottom-6"
      data-chat-launcher
    >
      <StubIcon />
      <span className="absolute top-[13px] right-[13px] h-2 w-2 rounded-full border-2 border-ink bg-exit" aria-hidden />
    </button>
  );
}
