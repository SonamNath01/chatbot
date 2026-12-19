"use client";

import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { player } from "@/lib/voice/client";
import { CardView } from "./cards";
import { CallbackForm } from "./cards/handoff";
import { ChatCtx, useChatCtx } from "./context";
import { PauseIcon, PlayIcon } from "./icons";
import { ReelIndicator } from "./reel";
import { RichText } from "./rich-text";
import type { UiMessage } from "./types";

function PlayButton({ m, label }: { m: UiMessage; label: boolean }) {
  const { t } = useChatCtx();
  const st = useSyncExternalStore(player.subscribe, player.get, player.get);
  const mine = st.id === m.id;
  const playing = mine && st.status === "playing";
  const loading = mine && st.status === "loading";
  return (
    <button
      type="button"
      onClick={() => player.toggle(m.id, m.text, m.language ?? "en")}
      aria-label={playing ? t.pause : loading ? t.loadingVoice : t.play}
      aria-pressed={playing}
      className="micro text-ink-3 hover:bg-paper-2 hover:text-ink mt-1.5 inline-flex h-7 items-center gap-1.5 rounded-xs pr-2 pl-1 transition-colors"
    >
      <span className="grid h-5 w-5 place-items-center rounded-full border border-current">
        {loading ? (
          <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
        ) : playing ? (
          <PauseIcon width={10} height={10} />
        ) : (
          <PlayIcon width={10} height={10} />
        )}
      </span>
      {playing ? (
        <Bars />
      ) : (
        <span className={label || loading ? "" : "sr-only"}>
          {loading ? t.loadingVoice : t.play}
        </span>
      )}
    </button>
  );
}

function Bars() {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.span
          key={i}
          className="w-[2px] bg-current"
          animate={{ height: ["30%", "100%", "45%", "80%", "30%"] }}
          transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.1 }}
        />
      ))}
    </span>
  );
}

function Message({ m, isLast, voice }: { m: UiMessage; isLast: boolean; voice: boolean }) {
  const ctx = useChatCtx();
  const { t, reduced } = ctx;
  const enter = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 } }
    : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } };
  if (m.role === "user") {
    return (
      <motion.li
        {...enter}
        transition={{ duration: 0.28, ease: [0.2, 0.7, 0.1, 1] }}
        className="flex justify-end"
      >
        <div className="bg-ink text-paper max-w-[82%] px-3.5 py-2.5 text-[14.5px] leading-snug">
          <span className="sr-only">{t.you}: </span>
          {m.viaVoice ? <span className="micro text-paper/60 mb-1 block">● voice</span> : null}
          <span className="whitespace-pre-wrap">{m.text}</span>
        </div>
      </motion.li>
    );
  }
  if (m.role === "system") {
    return (
      <motion.li {...enter} className="space-y-2">
        {m.cards.map((c, i) => (
          <CardView key={i} card={c} />
        ))}
        {m.text ? <p className="micro text-ink-3 text-center">{m.text}</p> : null}
      </motion.li>
    );
  }
  const staff = m.role === "staff";
  return (
    <motion.li
      {...enter}
      transition={{ duration: 0.32, ease: [0.2, 0.7, 0.1, 1] }}
      className="space-y-2.5"
    >
      {m.text || m.status === "streaming" ? (
        <div className={staff ? "border-go bg-paper-2 border-l-2 py-2.5 pr-3 pl-3" : ""}>
          {staff ? (
            <p className="micro text-go mb-1 flex items-center gap-1.5">
              <span className="bg-go h-1.5 w-1.5 rounded-full" />
              {t.staff} · {m.staffName ?? "Priya"}
            </p>
          ) : (
            <span className="sr-only">{t.assistant}: </span>
          )}
          <div
            className="text-ink text-[14.5px] leading-[1.55]"
            aria-hidden={m.status === "streaming"}
          >
            <RichText text={m.text} />
            {m.status === "streaming" && m.text && !reduced ? (
              <span
                className="bg-exit ml-0.5 inline-block h-[1em] w-[2px] translate-y-[3px] animate-pulse"
                aria-hidden
              />
            ) : null}
          </div>
          {voice && !staff && m.status === "done" && m.text ? (
            <PlayButton m={m} label={isLast} />
          ) : null}
        </div>
      ) : null}
      {m.cards.length ? (
        <ChatCtx.Provider value={{ ...ctx, live: isLast }}>
          <div className="space-y-2.5">
            {m.cards.map((c, i) => (
              <motion.div
                key={i}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 34, delay: i * 0.05 }}
              >
                <CardView card={c} />
              </motion.div>
            ))}
          </div>
        </ChatCtx.Provider>
      ) : null}
    </motion.li>
  );
}

export function MessageList({
  voice,
  showCallback,
  greeting,
}: {
  voice: boolean;
  showCallback: boolean;
  greeting: string;
}) {
  const ctx = useChatCtx();
  const { chat, t } = ctx;
  const scroller = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(true);

  const lastAssistantIdx = chat.messages.findLastIndex((m) => m.role !== "user");

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stuck) el.scrollTop = el.scrollHeight;
  });

  const lastMsg = chat.messages[chat.messages.length - 1];
  const announce =
    lastMsg && lastMsg.role !== "user" && lastMsg.status === "done" && lastMsg.text
      ? `${lastMsg.role === "staff" ? t.staff : t.assistant}: ${lastMsg.text}`
      : "";

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
        }}
        className="h-full [scrollbar-width:thin] overflow-y-auto overscroll-contain px-4 pt-4 pb-3"
        role="log"
        aria-label={t.title}
      >
        <div className="mb-5">
          <p className="micro text-exit">Interval · {t.online}</p>
          <p className="font-display text-ink mt-2 text-[26px] leading-[1.05]">{greeting}</p>
        </div>
        <ul className="space-y-4">
          {chat.messages.map((m, i) => (
            <Message key={m.id} m={m} isLast={i === lastAssistantIdx} voice={voice} />
          ))}
          {showCallback ? (
            <li>
              <CallbackForm />
            </li>
          ) : null}
        </ul>
        <AnimatePresence>
          {chat.thinking ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3"
            >
              <ReelIndicator label={t.thinking} />
            </motion.div>
          ) : chat.staffTyping ? (
            <p className="micro text-go mt-3">{t.staff} …</p>
          ) : null}
        </AnimatePresence>
        {chat.error ? (
          <div
            className="border-exit/30 bg-exit-wash text-exit-ink mt-3 flex items-center justify-between gap-3 border px-3 py-2.5 text-[13px]"
            role="alert"
          >
            <span>
              {chat.error.offline ? t.errorOffline : chat.error.message || t.errorGeneric}
            </span>
            {chat.error.retry ? (
              <button
                type="button"
                className="micro shrink-0 underline underline-offset-4"
                onClick={() => chat.send(chat.error!.retry!)}
              >
                {t.retry}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {!stuck ? (
        <button
          type="button"
          onClick={() =>
            scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })
          }
          className="micro bg-ink text-paper shadow-lift absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5"
        >
          ↓ {t.newMessages}
        </button>
      ) : null}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
    </div>
  );
}
