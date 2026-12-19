"use client";

import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useDragControls,
  useReducedMotion,
} from "motion/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import { spring } from "@/lib/motion";
import type { Language } from "@/lib/types";
import { player } from "@/lib/voice/client";
import type { ChatMessages } from "@/messages/chat";
import { Composer, type ComposerHandle } from "./composer";
import { ChatCtx, type ChatCtxValue } from "./context";
import { CloseIcon, PersonIcon, RestartIcon, SpeakerIcon, StubIcon } from "./icons";
import { MessageList } from "./messages";
import { defaultReplies, pageReply, QuickReplies } from "./quick-replies";
import type { ChatConfig, ChatPage, ConvStatus, UiMessage } from "./types";
import { useChat } from "./use-chat";

const SHELL = "ivl-chat-shell";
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
    const mq = window.matchMedia("(max-width: 640px)");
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
    if (
      open ||
      localStorage.getItem(GREETED) ||
      /^\/[a-z]{2}\/(book|bookings|pay)(\/|$)/.test(pathname)
    )
      return;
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
    if (startOpen) track("chat_open", { path: pathRef.current });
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
        const st = ev.status as ConvStatus;
        setStatus(st);
        const card =
          st === "human"
            ? "joined"
            : st === "bot"
              ? "returned"
              : st === "waiting_human"
                ? "waiting"
                : null;
        if (card)
          setMessages((ms) => {
            const last = ms[ms.length - 1];
            if (
              last?.role === "system" &&
              last.cards[0]?.kind === "handoff" &&
              last.cards[0].status === card
            )
              return ms;
            return [
              ...ms,
              {
                id: `sys-${Date.now()}`,
                role: "system",
                text: "",
                cards: [{ kind: "handoff", status: card, staffName: ev.staffName }],
                status: "done",
                createdAt: new Date().toISOString(),
              },
            ];
          });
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
  const panelTransition = reduced ? { duration: 0.12 } : spring.panel;

  return (
    <ChatCtx.Provider value={ctx}>
      <LayoutGroup id="ivl-chat">
        <AnimatePresence>
          {!open ? (
            <motion.div
              key="launcher"
              className="fixed right-5 bottom-5 z-[60] flex flex-col items-end gap-3 sm:right-6 sm:bottom-6"
              exit={{ opacity: 1 }}
            >
              <AnimatePresence>
                {greet ? (
                  <motion.div
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={reduced ? { duration: 0.12 } : spring.panel}
                    className="border-rule bg-paper shadow-float relative w-[272px] origin-bottom-right border p-4 pr-9"
                    role="dialog"
                    aria-label={t.title}
                  >
                    <p className="micro text-exit">{t.title}</p>
                    <button
                      type="button"
                      onClick={openPanel}
                      className="text-ink mt-1.5 text-left text-[14px] leading-snug hover:underline hover:underline-offset-4"
                    >
                      {greeting}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGreet(false);
                        localStorage.setItem(GREETED, "1");
                      }}
                      aria-label={t.dismiss}
                      className="text-ink-3 hover:text-ink absolute top-2.5 right-2.5 grid h-7 w-7 place-items-center"
                    >
                      <CloseIcon width={14} height={14} />
                    </button>
                    <span
                      className="border-rule bg-paper absolute right-6 -bottom-[7px] h-3 w-3 rotate-45 border-r border-b"
                      aria-hidden
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <motion.button
                ref={launcherRef}
                layoutId={SHELL}
                type="button"
                onClick={openPanel}
                aria-label={t.launcher}
                aria-haspopup="dialog"
                aria-expanded={false}
                transition={panelTransition}
                whileHover={reduced ? undefined : { scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                style={{ borderRadius: 999 }}
                className="group bg-ink text-paper shadow-float relative grid h-[60px] w-[60px] place-items-center outline-offset-4"
                data-chat-launcher
              >
                <motion.span
                  className="grid place-items-center"
                  animate={
                    reduced ? undefined : { rotate: [0, 0, -9, 4, 0, 0], y: [0, 0, -1, 0, 0, 0] }
                  }
                  transition={{
                    repeat: Infinity,
                    duration: 7,
                    times: [0, 0.72, 0.78, 0.84, 0.9, 1],
                    ease: "easeInOut",
                  }}
                >
                  <StubIcon />
                </motion.span>
                <span
                  className="border-ink bg-exit absolute top-[13px] right-[13px] h-2 w-2 rounded-full border-2"
                  aria-hidden
                />
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              key="panel"
              ref={panelRef}
              layoutId={SHELL}
              role="dialog"
              aria-modal="true"
              aria-label={t.title}
              transition={panelTransition}
              style={{ borderRadius: 0 }}
              drag={mobile ? "y" : false}
              dragControls={drag}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 140 || info.velocity.y > 700) closePanel();
              }}
              className="border-rule bg-paper text-ink shadow-float fixed inset-0 z-[60] flex flex-col overflow-clip sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(680px,calc(100dvh-48px))] sm:w-[420px] sm:border"
              data-chat-panel
            >
              <motion.div
                className="flex min-h-0 flex-1 flex-col"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: reduced ? 0 : 0.12, duration: 0.2 }}
              >
                {mobile ? (
                  <div
                    className="flex touch-none justify-center pt-2 pb-1"
                    onPointerDown={(e) => drag.start(e)}
                    aria-hidden
                  >
                    <span
                      className="bg-rule-strong h-1 w-10 rounded-full"
                      title={t.dragToMinimise}
                    />
                  </div>
                ) : null}
                <header className="border-rule flex items-center gap-3 border-b px-4 py-3">
                  <span
                    className="bg-ink text-paper hidden h-9 w-9 shrink-0 place-items-center rounded-full min-[400px]:grid"
                    aria-hidden
                  >
                    <StubIcon width={20} height={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display truncate text-[21px] leading-none">{t.title}</p>
                    <p className="micro text-ink-3 mt-1 flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${chat.status === "human" ? "bg-go" : chat.status === "waiting_human" ? "bg-caution" : "bg-exit"}`}
                      />
                      <span className="truncate">
                        {chat.status === "human"
                          ? t.staff
                          : chat.status === "waiting_human"
                            ? t.handoffWaiting
                            : t.online}
                      </span>
                    </p>
                  </div>
                  {config.voiceEnabled ? (
                    <button
                      type="button"
                      onClick={() => {
                        const v = !autoSpeak;
                        setAutoSpeak(v);
                        localStorage.setItem(AUTOSPEAK, v ? "1" : "0");
                        if (!v) player.stop();
                      }}
                      aria-pressed={autoSpeak}
                      aria-label={t.autoSpeak}
                      title={t.autoSpeak}
                      className={`hover:bg-paper-2 grid h-9 w-9 place-items-center rounded-xs transition-colors ${autoSpeak ? "text-exit" : "text-ink-3"}`}
                    >
                      <SpeakerIcon on={autoSpeak} />
                    </button>
                  ) : null}
                  {config.handoffEnabled && chat.status === "bot" ? (
                    <button
                      type="button"
                      onClick={() => chat.requestHandoff("Customer asked for a person")}
                      aria-label={t.talkToHuman}
                      title={t.talkToHuman}
                      className="text-ink-3 hover:bg-paper-2 hover:text-ink grid h-9 w-9 place-items-center rounded-xs transition-colors"
                      disabled={chat.busy}
                    >
                      <PersonIcon />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    aria-label={t.startOver}
                    title={t.startOver}
                    className="text-ink-3 hover:bg-paper-2 hover:text-ink grid h-9 w-9 place-items-center rounded-xs transition-colors"
                  >
                    <RestartIcon />
                  </button>
                  <button
                    type="button"
                    onClick={closePanel}
                    aria-label={mobile ? t.minimise : t.close}
                    className="text-ink hover:bg-paper-2 grid h-9 w-9 place-items-center rounded-xs transition-colors"
                  >
                    <CloseIcon />
                  </button>
                </header>
                <AnimatePresence>
                  {confirmReset ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-rule bg-paper-2 overflow-hidden border-b"
                      role="alertdialog"
                      aria-label={t.startOverConfirm}
                    >
                      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                        <p className="mr-auto text-[13.5px]">{t.startOverConfirm}</p>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="hover:bg-paper-3 h-8 rounded-xs px-3 text-[13px]"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          autoFocus
                          onClick={async () => {
                            setConfirmReset(false);
                            player.stop();
                            await chat.reset();
                            composer.current?.focus();
                          }}
                          className="bg-ink text-paper h-8 rounded-xs px-3 text-[13px] font-medium"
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
                <p className="micro border-rule text-ink-3 border-t px-4 py-1.5 text-center text-[10px] max-sm:pb-[max(6px,env(safe-area-inset-bottom))]">
                  {t.poweredBy}
                </p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </LayoutGroup>
    </ChatCtx.Provider>
  );
}
