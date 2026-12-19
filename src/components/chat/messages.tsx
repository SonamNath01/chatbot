"use client";

import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { player } from "@/lib/voice/client";
import { CardView } from "./cards";
import { CallbackForm } from "./cards/handoff";
import { ChatCtx, useChatCtx } from "./context";
import { DownIcon, MicIcon, PauseIcon, PlayIcon } from "./icons";
import { RichText } from "./rich-text";
import type { UiMessage } from "./types";

function PlayButton({ m, label }: { m: UiMessage; label: boolean }) {
  const { t } = useChatCtx();
  const st = useSyncExternalStore(player.subscribe, player.get, player.get);
  const mine = st.id === m.id;
  const playing = mine && st.status === "playing";
  const loading = mine && st.status === "loading";
  const show = label || loading || playing;
  return (
    <button
      type="button"
      onClick={() => player.toggle(m.id, m.text, m.language ?? "en")}
      aria-label={playing ? t.pause : loading ? t.loadingVoice : t.play}
      aria-pressed={playing}
      className="c-play"
      data-icon-only={show ? undefined : ""}
    >
      <span>{playing ? <PauseIcon /> : <PlayIcon />}</span>
      {playing ? (
        <span className="c-bars" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      ) : loading ? (
        <span className="c-bars" aria-hidden data-loading>
          <i />
          <i />
          <i />
        </span>
      ) : (
        <span className={show ? undefined : "sr-only"}>{t.play}</span>
      )}
    </button>
  );
}

const EASE = [0.16, 1, 0.3, 1] as const;

function Message({
  m,
  isLast,
  voice,
  delay,
}: {
  m: UiMessage;
  isLast: boolean;
  voice: boolean;
  delay: number;
}) {
  const ctx = useChatCtx();
  const { t, reduced } = ctx;
  const enter = {
    initial: reduced ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0.12 : 0.7, ease: EASE, delay },
  };
  if (m.role === "user") {
    return (
      <motion.li {...enter} className="c-msg me">
        <span className="sr-only">{t.you}: </span>
        {m.viaVoice ? (
          <span className="via">
            <MicIcon />
            {t.voice}
          </span>
        ) : null}
        <span className="block whitespace-pre-wrap">{m.text}</span>
      </motion.li>
    );
  }
  if (m.role === "system") {
    return (
      <motion.li {...enter} className="c-msg grid gap-2">
        {m.cards.map((c, i) => (
          <CardView key={i} card={c} />
        ))}
        {m.text ? <p className="c-sys">{m.text}</p> : null}
      </motion.li>
    );
  }
  const staff = m.role === "staff";
  const name = m.staffName ?? "Priya";
  const body = (
    <>
      {m.text || m.status === "streaming" ? (
        <div>
          {staff ? (
            <span className="who">
              {name} · {t.staff}
            </span>
          ) : (
            <span className="sr-only">{t.assistant}: </span>
          )}
          <div
            className="c-text"
            aria-hidden={m.status === "streaming"}
            data-streaming={m.status === "streaming" ? "" : undefined}
          >
            <RichText text={m.text} />
            {m.status === "streaming" && !reduced ? <span className="c-caret" aria-hidden /> : null}
          </div>
          {voice && !staff && m.status === "done" && m.text ? (
            <PlayButton m={m} label={isLast} />
          ) : null}
        </div>
      ) : null}
      {m.cards.length ? (
        <ChatCtx.Provider value={{ ...ctx, live: isLast }}>
          <div className="c-cards">
            {m.cards.map((c, i) => (
              <motion.div
                key={i}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: reduced ? 0.12 : 0.7,
                  ease: EASE,
                  delay: delay + 0.08 + i * 0.07,
                }}
                className="min-w-0"
              >
                <CardView card={c} />
              </motion.div>
            ))}
          </div>
        </ChatCtx.Provider>
      ) : null}
    </>
  );
  return (
    <motion.li {...enter} className={staff ? "c-msg c-staff" : "c-msg"}>
      {staff ? (
        <>
          <i aria-hidden>{name.charAt(0)}</i>
          <div className="min-w-0">{body}</div>
        </>
      ) : (
        body
      )}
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
  const { chat, t, reduced } = ctx;
  const scroller = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(true);
  const [intro] = useState(() => chat.messages.length);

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
  const delayOf = (i: number) =>
    reduced || i >= intro ? 0 : 0.25 + 0.1 * Math.max(0, i - (intro - 5));

  return (
    <div className="c-logwrap">
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
        }}
        className="c-log"
        role="log"
        aria-label={t.title}
      >
        <ul className="c-msgs">
          <motion.li
            className="c-msg"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0.12 : 0.7, ease: EASE, delay: reduced ? 0 : 0.2 }}
          >
            <div className="c-text">
              <p>{greeting}</p>
            </div>
            <p className="c-note">{t.poweredBy}</p>
          </motion.li>
          {chat.messages.map((m, i) => (
            <Message
              key={m.id}
              m={m}
              isLast={i === lastAssistantIdx}
              voice={voice}
              delay={delayOf(i)}
            />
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
              key="thinking"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="c-typing"
              role="status"
              aria-label={t.thinking}
            >
              <i />
              <i />
              <i />
            </motion.div>
          ) : chat.staffTyping ? (
            <motion.div
              key="staff"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="c-typing"
              role="status"
            >
              <i />
              <i />
              <i />
              <span>{t.staff}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>
        {chat.error ? (
          <div className="c-err" role="alert">
            <span>
              {chat.error.offline ? t.errorOffline : chat.error.message || t.errorGeneric}
            </span>
            {chat.error.retry ? (
              <button
                type="button"
                className="c-ghost"
                onClick={() => chat.send(chat.error!.retry!)}
              >
                {t.retry}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <AnimatePresence>
        {!stuck ? (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={() =>
              scroller.current?.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: reduced ? "auto" : "smooth",
              })
            }
            className="c-jump"
          >
            <DownIcon />
            {t.newMessages}
          </motion.button>
        ) : null}
      </AnimatePresence>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
    </div>
  );
}
