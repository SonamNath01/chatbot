"use client";

import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import type { Language } from "@/lib/types";
import { player } from "@/lib/voice/client";
import type { ChatMessages } from "@/messages/chat";
import { Composer, type ComposerHandle } from "./composer";
import { ChatCtx, type ChatCtxValue } from "./context";
import { AskBar, isBookingPath } from "./ask-bar";
import { CloseIcon, PersonIcon, RestartIcon, SpeakerIcon } from "./icons";
import { MessageList } from "./messages";
import { defaultReplies, pageReply, QuickReplies } from "./quick-replies";
import type { ChatConfig, ChatPage, ConvStatus, UiMessage } from "./types";
import { useChat } from "./use-chat";
import "./chat.css";

const GREETED = "ivl:chat:greeted";
const AUTOSPEAK = "ivl:chat:autospeak";
const OPEN = "ivl:chat:open";

export function parsePage(pathname: string): ChatPage {
  const seg = pathname.split("/").filter(Boolean);
  const rest = seg.slice(1);
  const page: ChatPage = { path: pathname };
  if (rest[0] === "movies" && rest[1]) page.filmSlug = rest[1];
  if ((rest[0] === "book" || rest[0] === "seats") && rest[1]) page.showId = rest[1];
  if (rest[0] === "cinemas" && rest[1]) page.cinemaSlug = rest[1];
  return page;
}

const track = (name: string, props?: Record<string, string | number | boolean>) =>
  fetch("/api/track", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, props }),
    keepalive: true,
  }).catch(() => {});

function useIsMobile() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
}

function inHours(open = "09:00", close = "23:00") {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const m = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = open.split(":").map(Number);
  const [ch, cm] = close.split(":").map(Number);
  return m >= oh * 60 + om && m < ch * 60 + cm;
}

export default function ChatApp({
  locale,
  t,
  startOpen,
  pendingAsk,
}: {
  locale: Locale;
  t: ChatMessages;
  startOpen: boolean;
  pendingAsk: string | null;
}) {
  const reducedPref = useReducedMotion();
  const [reducedSite] = useState(() => document.documentElement.dataset.motion === "reduced");
  const reduced = !!reducedPref || reducedSite;
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  const mobile = useIsMobile();
  const [open, setOpen] = useState(startOpen);
  const [greet, setGreet] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [config, setConfig] = useState<ChatConfig>({
    greeting: { en: "", hi: "", gu: "" },
    voiceEnabled: true,
    handoffEnabled: true,
    open: inHours(),
  });
  const [autoSpeak, setAutoSpeak] = useState(() => localStorage.getItem(AUTOSPEAK) === "1");
  const lastVoiceLang = useRef<Language | null>(null);
  const autoSpeakRef = useRef(autoSpeak);
  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const drag = useDragControls();

  const onAssistantDone = useCallback((m: UiMessage) => {
    const spoke = lastVoiceLang.current;
    if (!m.text || (!autoSpeakRef.current && !spoke)) return;
    lastVoiceLang.current = null;
    player.play(m.id, m.text, m.language ?? spoke ?? "en");
  }, []);

  const chat = useChat({
    locale,
    getPage: () => parsePage(pathRef.current),
    reducedMotion: reduced,
    onAssistantDone,
  });

  useEffect(() => {
    fetch("/api/chat/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (c: (Partial<ChatConfig> & { workingHours?: { open: string; close: string } }) | null) => {
          if (!c) return;
          setConfig((p) => ({
            greeting: { ...p.greeting, ...(c.greeting ?? {}) },
            voiceEnabled: c.voiceEnabled ?? p.voiceEnabled,
            handoffEnabled: c.handoffEnabled ?? p.handoffEnabled,
            open:
              c.open ??
              (c.workingHours ? inHours(c.workingHours.open, c.workingHours.close) : p.open),
          }));
        },
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (open || localStorage.getItem(GREETED) || isBookingPath(pathname)) return;
    const id = setTimeout(() => setGreet(true), 4000);
    return () => clearTimeout(id);
  }, [open, pathname]);

  const openPanel = useCallback(() => {
    restoreFocus.current = document.activeElement as HTMLElement | null;
    setGreet(false);
    localStorage.setItem(GREETED, "1");
    setOpen(true);
    sessionStorage.setItem(OPEN, "1");
    track("chat_open", { path: pathRef.current });
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    setConfirmReset(false);
    sessionStorage.removeItem(OPEN);
    player.stop();
    requestAnimationFrame(() =>
      (restoreFocus.current && document.contains(restoreFocus.current)
        ? restoreFocus.current
        : launcherRef.current
      )?.focus(),
    );
  }, []);

  useEffect(() => {
    if (!startOpen) return;
    sessionStorage.setItem(OPEN, "1");
    localStorage.setItem(GREETED, "1");
    track("chat_open", { path: pathRef.current });
  }, [startOpen]);

  const pendingAskRef = useRef(pendingAsk);
  useEffect(() => {
    if (!chat.hydrated || !pendingAskRef.current) return;
    const ask = pendingAskRef.current;
    pendingAskRef.current = null;
    chat.send({ message: ask });
  }, [chat.hydrated, chat]);

  useEffect(() => {
    const onEvent = (e: Event) => {
      const d = (e as CustomEvent<{ open?: boolean; ask?: string }>).detail ?? {};
      if (d.open === false) return closePanel();
      openPanel();
      if (d.ask) chat.send({ message: d.ask });
    };
    window.addEventListener("interval:chat", onEvent);
    return () => window.removeEventListener("interval:chat", onEvent);
  }, [openPanel, closePanel, chat]);

  useEffect(() => {
    if (open && chat.conversationId && chat.hydrated) chat.syncHistory(chat.conversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chat.hydrated]);

  const { conversationId, status, setStatus, setMessages, setStaffTyping } = chat;
  useEffect(() => {
    if (!conversationId || (!open && status === "bot")) return;
    const es = new EventSource(`/api/chat/${conversationId}/live`);
    let typingTimer: ReturnType<typeof setTimeout> | undefined;
    es.onmessage = (e) => {
      let ev: {
        type: string;
        message?: {
          id: string;
          role: string;
          content: string;
          cards?: unknown[];
          staffName?: string;
          createdAt: string;
        };
        status?: string;
        staffName?: string;
        who?: string;
      };
      try {
        ev = JSON.parse(e.data);
      } catch {
        return;
      }
      if (ev.type === "message" && ev.message) {
        const m = ev.message;
        if (m.role === "user") return;
        setStaffTyping(false);
        setMessages((ms) =>
          ms.some((x) => x.id === m.id)
            ? ms
            : [
                ...ms,
                {
                  id: m.id,
                  role: m.role === "staff" ? "staff" : m.role === "system" ? "system" : "assistant",
                  text: m.content,
                  cards: (m.cards ?? []) as UiMessage["cards"],
                  staffName: m.staffName,
                  status: "done",
                  createdAt: m.createdAt,
                },
              ],
        );
      } else if (ev.type === "conversation" && ev.status) {
        setStatus(ev.status as ConvStatus);
      } else if (ev.type === "typing" && ev.who === "staff") {
        setStaffTyping(true);
        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => setStaffTyping(false), 4000);
      }
    };
    return () => {
      clearTimeout(typingTimer);
      es.close();
    };
  }, [conversationId, open, status, setStatus, setMessages, setStaffTyping]);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => composer.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmReset) setConfirmReset(false);
        else closePanel();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const f = [
        ...panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (!panelRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, confirmReset, closePanel]);

  useEffect(() => {
    if (!open || !mobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, mobile]);

  const [nudgedOn, setNudgedOn] = useState<string | null>(null);
  const lastRole = chat.messages[chat.messages.length - 1]?.role;
  useEffect(() => {
    if (lastRole === "user") setNudgedOn(pathRef.current);
  }, [lastRole, chat.messages.length]);

  const ctx: ChatCtxValue = useMemo(
    () => ({ t, locale, chat, reduced, live: true }),
    [t, locale, chat, reduced],
  );
  const greeting = config.greeting[locale] || t.greetingFallback;
  const here =
    chat.status === "bot" && nudgedOn !== pathname ? pageReply(t, parsePage(pathname)) : null;
  const base = chat.quickReplies.length
    ? chat.quickReplies
    : !chat.messages.length
      ? defaultReplies(t)
      : [];
  const replies = here ? [here, ...base.filter((r) => r.value !== "/page")] : base;
  const showCallback =
    !config.open &&
    config.handoffEnabled &&
    chat.status === "waiting_human" &&
    !chat.messages.some((m) =>
      m.cards.some((c) => c.kind === "handoff" && c.status === "callback"),
    );
  const ease = [0.16, 1, 0.3, 1] as const;
  const off = mobile ? { y: "105%" } : { x: "calc(100% + 24px)" };
  const tools = [
    config.voiceEnabled ? (
      <button
        key="speak"
        type="button"
        className="c-ib"
        onClick={() => {
          const v = !autoSpeak;
          setAutoSpeak(v);
          localStorage.setItem(AUTOSPEAK, v ? "1" : "0");
          if (!v) player.stop();
        }}
        aria-pressed={autoSpeak}
        aria-label={t.autoSpeak}
        title={t.autoSpeak}
      >
        <SpeakerIcon on={autoSpeak} />
      </button>
    ) : null,
    config.handoffEnabled && chat.status === "bot" ? (
      <button
        key="human"
        type="button"
        className="c-ib"
        onClick={() => chat.requestHandoff("Customer asked for a person")}
        aria-label={t.talkToHuman}
        title={t.talkToHuman}
        disabled={chat.busy}
      >
        <PersonIcon />
      </button>
    ) : null,
    <button
      key="reset"
      type="button"
      className="c-ib"
      onClick={() => setConfirmReset(true)}
      aria-label={t.startOver}
      title={t.startOver}
    >
      <RestartIcon />
    </button>,
    <button
      key="close"
      type="button"
      className="c-ib"
      onClick={closePanel}
      aria-label={mobile ? t.minimise : t.close}
    >
      <CloseIcon />
    </button>,
  ];

  return (
    <ChatCtx.Provider value={ctx}>
      <AnimatePresence>
        {greet && !open ? (
          <motion.div
            key="greet"
            className="ivl-greet"
            role="dialog"
            aria-label={t.title}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: reduced ? 0.12 : 0.5, ease }}
          >
            <button type="button" onClick={openPanel}>
              <b>{t.ask}</b>
              {greeting}
            </button>
            <button
              type="button"
              className="c-ib x"
              onClick={() => {
                setGreet(false);
                localStorage.setItem(GREETED, "1");
              }}
              aria-label={t.dismiss}
            >
              <CloseIcon width={16} height={16} />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <AskBar
        ref={launcherRef}
        t={t}
        corner={isBookingPath(pathname)}
        hidden={open}
        onOpen={openPanel}
      />
      <AnimatePresence>
        {open ? (
          <motion.div
            key="scrim"
            className="ivl-scrim"
            aria-hidden
            onClick={closePanel}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease }}
          />
        ) : null}
        {open ? (
          <motion.div
            key="panel"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.title}
            className="ivl-chat"
            initial={reduced ? { opacity: 0 } : off}
            animate={reduced ? { opacity: 1 } : { x: 0, y: 0 }}
            exit={reduced ? { opacity: 0 } : off}
            transition={reduced ? { duration: 0.12 } : { duration: 0.7, ease }}
            drag={mobile ? "y" : false}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 140 || info.velocity.y > 700) closePanel();
            }}
            data-chat-panel
          >
            <header
              className="c-head"
              onPointerDown={(e) => {
                if (mobile && !(e.target as HTMLElement).closest("button")) drag.start(e);
              }}
            >
              <span className="c-grab" aria-hidden title={t.dragToMinimise} />
              <span className="c-avatar" aria-hidden>
                <i />
              </span>
              <div className="c-id">
                <b>
                  Interval
                  <i data-tone={chat.status === "waiting_human" ? "wait" : undefined} />
                </b>
                <small>
                  {chat.status === "human"
                    ? t.staff
                    : chat.status === "waiting_human"
                      ? t.handoffWaiting
                      : t.tagline}
                </small>
              </div>
              <div className="c-tools">{tools}</div>
            </header>
            <AnimatePresence>
              {confirmReset ? (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.35, ease }}
                  className="c-confirm"
                  role="alertdialog"
                  aria-label={t.startOverConfirm}
                >
                  <div>
                    <p>{t.startOverConfirm}</p>
                    <button
                      type="button"
                      className="c-ghost"
                      onClick={() => setConfirmReset(false)}
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      className="c-mini"
                      autoFocus
                      onClick={async () => {
                        setConfirmReset(false);
                        player.stop();
                        await chat.reset();
                        composer.current?.focus();
                      }}
                    >
                      {t.yes}
                    </button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
            <MessageList
              voice={config.voiceEnabled}
              showCallback={showCallback}
              greeting={greeting}
            />
            <QuickReplies replies={replies} prompt={here?.prompt} />
            <Composer
              ref={composer}
              voiceEnabled={config.voiceEnabled}
              onVoiceUsed={(l) => (lastVoiceLang.current = l)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ChatCtx.Provider>
  );
}
