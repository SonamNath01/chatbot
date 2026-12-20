"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import type { Locale } from "@/lib/i18n/config";
import type { ChatMessages } from "@/messages/chat";
import { AskBar, isBookingPath } from "./ask-bar";
import "./chat.css";

const noop = () => () => {};

type AppProps = {
  locale: Locale;
  t: ChatMessages;
  startOpen: boolean;
  pendingAsk: string | null;
  embed?: boolean;
  parentOrigin?: string;
};

/**
 * Paints a zero-JS-cost launcher immediately and loads the full chat bundle when the browser is
 * idle (or on first interaction), so the widget never competes with the page's LCP.
 */
export function ChatLoader({
  locale,
  t,
  embed = false,
  parentOrigin,
}: {
  locale: Locale;
  t: ChatMessages;
  embed?: boolean;
  parentOrigin?: string;
}) {
  const [App, setApp] = useState<ComponentType<AppProps> | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const loading = useRef(false);
  const wantOpen = useRef(false);
  const corner = useSyncExternalStore(
    noop,
    () => isBookingPath(location.pathname),
    () => false,
  );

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
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
    };
    const kick = () =>
      w.requestIdleCallback
        ? w.requestIdleCallback(load, { timeout: 4000 })
        : setTimeout(load, 2500);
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

  useEffect(() => {
    if (!embed || !parentOrigin || window.parent === window) return;
    const top = location.ancestorOrigins?.[0];
    if (top && top !== parentOrigin) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== parentOrigin) return;
      const d = e.data as { maxi?: unknown; ask?: unknown } | null;
      if (d?.maxi !== "open" && d?.maxi !== "close") return;
      const ask = typeof d.ask === "string" ? d.ask.trim().slice(0, 300) : "";
      window.dispatchEvent(
        new CustomEvent("interval:chat", {
          detail: d.maxi === "close" ? { open: false } : ask ? { ask } : {},
        }),
      );
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ maxi: "ready" }, parentOrigin);
    return () => window.removeEventListener("message", onMessage);
  }, [embed, parentOrigin]);

  if (App)
    return (
      <App
        locale={locale}
        t={t}
        startOpen={startOpen}
        pendingAsk={pendingAsk}
        embed={embed}
        parentOrigin={parentOrigin}
      />
    );
  return (
    <AskBar
      t={t}
      corner={corner || embed}
      onIntent={load}
      onOpen={() => {
        wantOpen.current = true;
        load();
      }}
    />
  );
}
