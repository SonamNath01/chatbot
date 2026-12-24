"use client";

import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { dirOf, isChatLang, type LangCode } from "@/lib/i18n/languages";
import type { Language } from "@/lib/types";
import { canSpeak, player } from "@/lib/voice/player";
import type { ChatMessages } from "@/messages/chat";
import { loadChatMessages } from "@/messages/chat/languages";
import { Composer, type ComposerHandle } from "./composer";
import { ChatCtx, type ChatCtxValue } from "./context";
import { AskBar, isBookingPath } from "./ask-bar";
import { fill } from "./format";
import { bookingStep, mascotMood, searchMessages, smartReplies, stageMessage } from "./flow";
import { AboutMaxi, ChatBar, ChatHeader, ChatMenu, type Panel } from "./header";
import { CloseIcon } from "./icons";
import { Maxi } from "./mascot";
import { MessageList } from "./messages";
import { AgentPicker, Banner, OfflineBanner, SearchBar, TranscriptForm } from "./panels";
import { setPrefs, speaks, speechRate, usePrefs, zoomOf } from "./prefs";
import { pageReply, QuickReplies } from "./quick-replies";
import type { ChatConfig, ChatPage, ConvStatus, UiMessage } from "./types";
import { Slip } from "./slip";
import { Stage } from "./stage";
import { useChat } from "./use-chat";
import "./chat.css";

const GREETED = "ivl:chat:greeted";
const OPEN = "ivl:chat:open";
const HELLO = "ivl:chat:hello";
const RESUMED = "ivl:chat:resumed";
const LITE_ASKED = "ivl:chat:lite-asked";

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

function useOnline() {
  return useSyncExternalStore(
    (l) => {
      addEventListener("online", l);
      addEventListener("offline", l);
      return () => {
        removeEventListener("online", l);
        removeEventListener("offline", l);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

function slowNetwork() {
  const c = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  return !!c && (!!c.saveData || c.effectiveType === "2g" || c.effectiveType === "slow-2g");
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
  t: pageT,
  startOpen,
  pendingAsk,
  embed = false,
  parentOrigin,
}: {
  locale: Locale;
  t: ChatMessages;
  startOpen: boolean;
  pendingAsk: string | null;
  embed?: boolean;
  parentOrigin?: string;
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
    ai: true,
    boxOffice: [],
    opensAt: "09:00",
    languages: [],
  });
  const prefs = usePrefs();
  const prefsRef = useRef(prefs);
  useEffect(() => {
    prefsRef.current = prefs;
    player.rate = speechRate(prefs);
    if (!speaks(prefs)) player.stop();
  }, [prefs]);
  const [lang, setLang] = useState<string>(locale);
  const uiLocale: Locale = isLocale(lang) ? lang : locale;
  const [langT, setLangT] = useState<ChatMessages | null>(null);
  const t = lang === locale || !langT ? pageT : langT;
  const [panel, setPanel] = useState<Panel>(null);
  const [expanded, setExpanded] = useState(false);
  const [waving, setWaving] = useState(false);
  const [hello, setHello] = useState(false);
  const [q, setQ] = useState("");
  const [ended, setEnded] = useState(false);
  const online = useOnline();
  const playing = useSyncExternalStore(player.subscribe, player.get, player.get);
  const lastVoiceLang = useRef<Language | null>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const torch = useRef<HTMLDivElement>(null);
  const drag = useDragControls();

  const onAssistantDone = useCallback((m: UiMessage) => {
    const spoke = lastVoiceLang.current;
    if (!m.text || (!speaks(prefsRef.current) && !spoke)) return;
    lastVoiceLang.current = null;
    player.play(m.id, m.text, m.lang ?? m.language ?? spoke ?? "en");
  }, []);

  const chat = useChat({
    locale,
    lang: lang === locale ? undefined : lang,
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
            ai: c.ai ?? p.ai,
            boxOffice: c.boxOffice ?? p.boxOffice,
            languages: c.languages ?? p.languages,
            opensAt: c.workingHours?.open ?? p.opensAt,
            open:
              c.open ??
              (c.workingHours ? inHours(c.workingHours.open, c.workingHours.close) : p.open),
          }));
        },
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (embed || open || localStorage.getItem(GREETED) || isBookingPath(pathname)) return;
    const id = setTimeout(() => setGreet(scrollY < 240), 4000);
    return () => clearTimeout(id);
  }, [embed, open, pathname]);

  useEffect(() => {
    if (!greet) return;
    const aside = () => {
      if (scrollY < 240) return;
      setGreet(false);
      localStorage.setItem(GREETED, "1");
    };
    addEventListener("scroll", aside, { passive: true });
    return () => removeEventListener("scroll", aside);
  }, [greet]);

  const openPanel = useCallback(() => {
    restoreFocus.current = document.activeElement as HTMLElement | null;
    setGreet(false);
    localStorage.setItem(GREETED, "1");
    setHello(false);
    setOpen(true);
    setWaving(true);
    sessionStorage.setItem(OPEN, "1");
    track("chat_open", { path: pathRef.current });
  }, []);

  useEffect(() => {
    if (!waving) return;
    const id = setTimeout(() => setWaving(false), 2800);
    return () => clearTimeout(id);
  }, [waving]);

  useEffect(() => {
    if (embed || open || !isBookingPath(pathname) || sessionStorage.getItem(HELLO)) return;
    const id = setTimeout(() => {
      sessionStorage.setItem(HELLO, "1");
      setHello(true);
      track("chat_hello", { path: pathRef.current });
    }, 20_000);
    return () => clearTimeout(id);
  }, [embed, open, pathname]);

  const closePanel = useCallback(() => {
    setOpen(false);
    setConfirmReset(false);
    setPanel(null);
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

  const { conversationId, status, setStatus, setMessages, setStaffTyping, syncHistory } = chat;
  const listening = open || status !== "bot";
  useEffect(() => {
    if (!conversationId || !listening) return;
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
      if (ev.type === "hello") {
        if (ev.status) setStatus(ev.status as ConvStatus);
        syncHistory(conversationId, true);
      } else if (ev.type === "message" && ev.message) {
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
  }, [conversationId, listening, setStatus, setMessages, setStaffTyping, syncHistory]);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => composer.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmReset) setConfirmReset(false);
        else if (panel) setPanel(null);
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
  }, [open, confirmReset, closePanel, panel]);

  useEffect(() => {
    if (!open || !mobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, mobile]);

  useEffect(() => {
    if (embed && parentOrigin) parent.postMessage({ maxi: open ? "open" : "close" }, parentOrigin);
  }, [embed, parentOrigin, open]);

  const pickPanel = (p: Panel) => {
    if (p !== "reset") return setPanel(p);
    setConfirmReset(true);
    setPanel(null);
  };

  const changeLang = useCallback(
    async (l: string) => {
      setLang(l);
      if (isLocale(l)) chat.setLanguage(l);
      if (l !== locale && isChatLang(l)) setLangT(await loadChatMessages(l as LangCode));
    },
    [chat, locale],
  );

  const [resume, setResume] = useState(() => {
    const last = chat.messages[chat.messages.length - 1];
    return (
      !!last &&
      !sessionStorage.getItem(RESUMED) &&
      Date.now() - new Date(last.createdAt).getTime() > 10 * 60_000
    );
  });
  const dismissResume = () => {
    sessionStorage.setItem(RESUMED, "1");
    setResume(false);
  };
  const [liteAsk, setLiteAsk] = useState(
    () => !prefs.lite && !localStorage.getItem(LITE_ASKED) && slowNetwork(),
  );
  const answerLite = (on: boolean) => {
    localStorage.setItem(LITE_ASKED, "1");
    setLiteAsk(false);
    if (on) setPrefs({ lite: true });
  };

  const celebrated = useRef(
    new Set(chat.messages.filter((m) => m.cards.some((c) => c.kind === "ticket")).map((m) => m.id)),
  );
  const lastMsg = chat.messages[chat.messages.length - 1];
  useEffect(() => {
    if (!lastMsg || lastMsg.status !== "done" || celebrated.current.has(lastMsg.id)) return;
    if (!lastMsg.cards.some((c) => c.kind === "ticket" && c.status === "paid")) return;
    celebrated.current.add(lastMsg.id);
    const p = prefsRef.current;
    if (reduced || p.lite || p.muted) return;
    import("./celebrate").then((m) => m.celebrate());
  }, [lastMsg, reduced]);

  const [nudgedOn, setNudgedOn] = useState<string | null>(null);
  const lastRole = chat.messages[chat.messages.length - 1]?.role;
  useEffect(() => {
    if (lastRole === "user") setNudgedOn(pathRef.current);
  }, [lastRole, chat.messages.length]);

  const ctx: ChatCtxValue = useMemo(
    () => ({ t, locale: uiLocale, chat, reduced: reduced || prefs.lite, live: true }),
    [t, uiLocale, chat, reduced, prefs.lite],
  );
  const greeting = (isLocale(lang) && config.greeting[lang]) || t.greetingFallback;
  const step = bookingStep(chat.messages);
  const printing =
    Object.keys(chat.plan).length > 0 &&
    !(lastMsg?.status === "done" && lastMsg.cards.some((c) => c.kind === "ticket"));
  const wide = expanded && !mobile;
  const staged = wide ? stageMessage(chat.messages) : undefined;
  const hits = useMemo(
    () => (panel === "search" ? searchMessages(chat.messages, q) : []),
    [panel, q, chat.messages],
  );
  const mood = waving
    ? "wave"
    : mascotMood({
        thinking: chat.thinking,
        streaming: lastMsg?.status === "streaming",
        error: !!chat.error,
        last: lastMsg,
      });
  const askAgent = () => {
    if (chat.status === "bot") setPanel(panel === "agent" ? null : "agent");
  };
  const closedNote = !config.open ? (
    <div className="c-closed">
      <p>{fill(t.mx.closedNow, { open: config.opensAt.replace(/^0/, "") })}</p>
      {config.boxOffice.length ? (
        <ul aria-label={t.mx.boxOffice}>
          {config.boxOffice.map((b) => (
            <li key={b.phone}>
              <span>{b.name}</span>
              <a href={`tel:${b.phone.replace(/\s/g, "")}`}>{b.phone}</a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  ) : null;
  const here =
    chat.status === "bot" && nudgedOn !== pathname ? pageReply(t, parsePage(pathname)) : null;
  const base = chat.quickReplies.length
    ? chat.quickReplies
    : !chat.messages.length
      ? []
      : chat.busy || chat.status !== "bot" || step
        ? []
        : smartReplies(lastMsg, {
            seeSeats: t.mx.seeSeats,
            another: t.mx.another,
            offers: t.mx.actions.offers,
            bookings: t.mx.actions.bookings,
          });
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
  return (
    <ChatCtx.Provider value={ctx}>
      <AnimatePresence>
        {(greet || hello) && !open ? (
          <motion.div
            key="greet"
            className="ivl-greet"
            role="dialog"
            aria-label={t.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.12 : 0.5, ease }}
          >
            <button type="button" onClick={openPanel} data-chat-launcher>
              {prefs.lite ? null : <Maxi mood="wave" size={48} />}
              <span className="say">
                <b>{t.ask}</b>
                <span>{hello ? t.mx.hello : greeting}</span>
              </span>
            </button>
            <button
              type="button"
              className="c-ib x"
              onClick={() => {
                setGreet(false);
                setHello(false);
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
        corner={embed || isBookingPath(pathname)}
        hidden={open || greet || hello}
        wiggle={hello && !reduced}
        onOpen={openPanel}
      />
      <AnimatePresence>
        {open && !embed ? (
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
            initial={reduced ? { opacity: 0 } : false}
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
            onPointerMove={(e) => {
              if (reduced || e.pointerType !== "mouse" || !torch.current) return;
              const r = e.currentTarget.getBoundingClientRect();
              torch.current.style.translate = `${e.clientX - r.left}px ${e.clientY - r.top}px`;
            }}
            data-chat-panel
            data-mood={mood}
            data-lighting={waving && !reduced ? "" : undefined}
            data-embed={embed ? "" : undefined}
            data-expanded={wide ? "" : undefined}
            data-senior={prefs.senior ? "" : undefined}
            data-easy={prefs.easy ? "" : undefined}
            data-contrast={prefs.contrast ? "" : undefined}
            data-lite={prefs.lite ? "" : undefined}
            style={{ ["--c-zoom" as string]: zoomOf(prefs) }}
            lang={lang}
            dir={isChatLang(lang) ? dirOf(lang) : undefined}
          >
            <div ref={torch} className="c-torch" aria-hidden />
            <ChatHeader
              t={t}
              lang={lang}
              languages={config.languages}
              onLang={changeLang}
              mood={mood}
              status={chat.status}
              staffName={chat.messages.findLast((m) => m.role === "staff")?.staffName}
              mobile={mobile}
              expanded={expanded}
              onExpand={() => setExpanded((v) => !v)}
              onMinimise={closePanel}
              onAgent={askAgent}
              agentEnabled={config.handoffEnabled}
              panel={panel}
              setPanel={setPanel}
              onDragStart={(e) => {
                if (mobile && !(e.target as HTMLElement).closest("button, select, label"))
                  drag.start(e);
              }}
            />
            <ChatBar
              t={t}
              voiceEnabled={config.voiceEnabled && canSpeak(lang)}
              speaking={playing.status === "playing" || playing.status === "loading"}
              onStop={() => player.stop()}
              quickHelp={!config.ai}
            />
            {panel === "menu" ? (
              <ChatMenu
                t={t}
                hasChat={chat.messages.length > 0}
                onPick={pickPanel}
                resumeHref={
                  chat.conversationId ? `/api/me/resume?c=${chat.conversationId}` : undefined
                }
              />
            ) : null}
            {panel === "about" ? (
              <div className="c-drop">
                <AboutMaxi t={t} locale={uiLocale} />
                {!config.ai ? <p className="c-note">{t.mx.quickHelpNote}</p> : null}
              </div>
            ) : null}
            {panel === "agent" ? (
              <div className="c-drop">
                <AgentPicker onDone={() => setPanel(null)} closed={closedNote} />
              </div>
            ) : null}
            {panel === "transcript" ? (
              <div className="c-drop">
                <TranscriptForm onDone={() => setPanel(null)} />
              </div>
            ) : null}
            {panel === "search" ? (
              <SearchBar
                q={q}
                setQ={setQ}
                count={hits.length}
                onClose={() => {
                  setPanel(null);
                  setQ("");
                }}
              />
            ) : null}
            {panel === "end" ? (
              <div className="c-confirm" role="alertdialog" aria-label={t.mx.endConfirm}>
                <div>
                  <p>{t.mx.endConfirm}</p>
                  <button type="button" className="c-ghost" onClick={() => setPanel("transcript")}>
                    {t.mx.transcript}
                  </button>
                  <button
                    type="button"
                    className="c-mini"
                    autoFocus
                    onClick={async () => {
                      setPanel(null);
                      player.stop();
                      track("chat_end", {});
                      await chat.reset();
                      setEnded(true);
                    }}
                  >
                    {t.mx.endChat}
                  </button>
                </div>
              </div>
            ) : null}
            {!online ? <OfflineBanner queued={chat.queued} /> : null}
            {liteAsk ? (
              <Banner
                actions={
                  <>
                    <button type="button" className="c-ghost" onClick={() => answerLite(false)}>
                      {t.mx.notNow}
                    </button>
                    <button type="button" className="c-mini" onClick={() => answerLite(true)}>
                      {t.mx.liteOn}
                    </button>
                  </>
                }
              >
                {t.mx.liteSuggest}
              </Banner>
            ) : null}
            {resume && chat.messages.length ? (
              <Banner
                actions={
                  <>
                    <button
                      type="button"
                      className="c-ghost"
                      onClick={async () => {
                        dismissResume();
                        await chat.reset();
                      }}
                    >
                      {t.mx.fresh}
                    </button>
                    <button type="button" className="c-mini" onClick={dismissResume}>
                      {t.mx.resume}
                    </button>
                  </>
                }
              >
                {t.mx.resumeTitle}
              </Banner>
            ) : null}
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
            <div className="c-main">
              <div className="c-talk">
                <AnimatePresence>
                  {printing ? (
                    <Slip
                      key="slip"
                      plan={chat.plan}
                      holdExpiresAt={step && step.step < 3 ? step.holdExpiresAt : null}
                    />
                  ) : null}
                </AnimatePresence>
                <MessageList
                  voice={config.voiceEnabled}
                  showCallback={showCallback}
                  greeting={ended ? t.mx.ended : greeting}
                  hits={hits}
                  stageId={staged?.id}
                  onAgent={askAgent}
                  onFaq={async () => {
                    const r = await fetch(`/api/chat/faqs?lang=${uiLocale}`).catch(() => null);
                    const j = r?.ok
                      ? ((await r.json()) as { items: { q: string; a: string }[] })
                      : null;
                    chat.addLocal({
                      role: "assistant",
                      text: j?.items.length ? t.mx.faqTitle : t.mx.faqEmpty,
                      cards: j?.items.length ? [{ kind: "faq", items: j.items }] : [],
                    });
                  }}
                />
                <QuickReplies
                  replies={prefs.senior || prefs.easy ? replies.slice(0, 3) : replies}
                  prompt={here?.prompt}
                />
                <Composer
                  ref={composer}
                  voiceEnabled={config.voiceEnabled}
                  onVoiceUsed={(l) => (lastVoiceLang.current = l)}
                />
              </div>
              {wide ? <Stage m={staged} mood={mood} /> : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ChatCtx.Provider>
  );
}
