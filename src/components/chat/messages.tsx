"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Aisle } from "@/components/ui/aisle";
import { canSpeak, player } from "@/lib/voice/player";
import { CardView } from "./cards";
import { CallbackForm } from "./cards/handoff";
import { ChatCtx, useChatCtx } from "./context";
import { Feedback, SourceTag } from "./feedback";
import { foldLabel } from "./flow";
import {
  ArrowIcon,
  BadgeIcon,
  DownIcon,
  MicIcon,
  MinIcon,
  PauseIcon,
  PersonIcon,
  PlayIcon,
} from "./icons";
import { RichText } from "./rich-text";
import { Times } from "./cards/films";
import { Art } from "./cards/primitives";
import { dayLabel } from "./format";
import { filmsTonight } from "./tonight";
import type { CardFilm } from "@/lib/types";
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
      onClick={() => player.toggle(m.id, m.text, m.lang ?? m.language ?? "en")}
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

/** Follow new content, but never push the start of the latest turn off the top. */
function restingScroll(el: HTMLElement) {
  if (el.querySelector(".c-hello")) return 0;
  const end = el.scrollHeight - el.clientHeight;
  const turn =
    [...el.querySelectorAll(".c-msg.me")].pop() ?? [...el.querySelectorAll(".c-msg")].pop();
  if (!turn) return end;
  const top = turn.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
  return Math.min(end, top - 16);
}

const EASE = [0.16, 1, 0.3, 1] as const;

function Message({
  m,
  isLast,
  voice,
  delay,
  hit,
  staged,
  onAgent,
}: {
  m: UiMessage;
  isLast: boolean;
  voice: boolean;
  delay: number;
  hit: boolean;
  staged: boolean;
  onAgent: () => void;
}) {
  const ctx = useChatCtx();
  const { t, reduced, chat } = ctx;
  const enter = {
    initial: reduced ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0.12 : 0.7, ease: EASE, delay },
  };
  if (m.role === "user") {
    return (
      <motion.li
        {...enter}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 44 }}
        className="c-msg me"
        data-hit={hit ? "" : undefined}
        data-msg={m.id}
        data-queued={m.queued ? "" : undefined}
      >
        <span className="sr-only">{t.you}: </span>
        {m.viaVoice ? (
          <span className="via">
            <MicIcon />
            {t.voice}
          </span>
        ) : null}
        <span className="block whitespace-pre-wrap">{m.text}</span>
        {m.queued ? <span className="c-queued">{t.mx.queued}</span> : null}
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
  const fold = isLast || staff ? null : foldLabel(m.cards, t);
  const name = m.staffName ?? "Priya";
  const body = (
    <>
      {m.text || m.status === "streaming" ? (
        <div>
          {staff ? (
            <span className="who">
              {name}
              <span className="c-badge">
                <BadgeIcon />
                {t.mx.staffBadge}
              </span>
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
        </div>
      ) : null}
      {m.unsure && m.status === "done" ? (
        <div className="c-unsure">
          <p>{t.mx.unsure}</p>
          {chat.status === "bot" ? (
            <button type="button" className="c-mini" onClick={onAgent}>
              <PersonIcon />
              {t.mx.askPerson}
            </button>
          ) : null}
        </div>
      ) : null}
      {fold ? (
        <details className="c-fold">
          <summary>
            <span>{fold}</span>
            <MinIcon />
          </summary>
          <ChatCtx.Provider value={{ ...ctx, live: false }}>
            <div className="c-cards">
              {m.cards.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          </ChatCtx.Provider>
        </details>
      ) : m.cards.length && !staged && m.status !== "streaming" ? (
        <ChatCtx.Provider value={{ ...ctx, live: isLast }}>
          <div className="c-cards">
            {m.cards.map((c, i) => (
              <motion.div
                key={i}
                initial={
                  c.kind === "ticket" ? false : reduced ? { opacity: 0 } : { opacity: 0, y: 18 }
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduced ? 0.12 : 0.7,
                  ease: EASE,
                  delay: delay + i * 0.12,
                }}
                className="min-w-0"
              >
                <CardView card={c} />
              </motion.div>
            ))}
          </div>
        </ChatCtx.Provider>
      ) : null}
      {m.status === "done" && !staff ? (
        <div className="c-foot">
          {voice && m.text && canSpeak(m.lang ?? m.language ?? "en") ? (
            <PlayButton m={m} label={isLast} />
          ) : null}
          {m.text && chat.conversationId ? <Feedback m={m} /> : null}
          <SourceTag m={m} />
        </div>
      ) : null}
      {isLast && m.mood === "upset" && chat.status === "bot" ? (
        <div className="c-unsure" data-tone="care">
          <p>{t.mx.upset}</p>
          <button type="button" className="c-mini" onClick={onAgent}>
            <PersonIcon />
            {t.mx.askPerson}
          </button>
        </div>
      ) : null}
    </>
  );
  return (
    <motion.li
      {...enter}
      className={staff ? "c-msg c-staff" : "c-msg"}
      data-hit={hit ? "" : undefined}
      data-last={isLast ? "" : undefined}
      data-msg={m.id}
    >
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

let tonight: CardFilm[] | null = null;

/** Real films with shows left today, so a guest can go straight to seats. */
function Tonight() {
  const { locale } = useChatCtx();
  const [films, setFilms] = useState(tonight);
  useEffect(() => {
    filmsTonight().then(
      (f) => setFilms((tonight = f)),
      () => setFilms((had) => had ?? []),
    );
  }, []);
  if (films && !films.length) return null;
  return (
    <section className="c-tonight" aria-busy={!films}>
      <h3>{dayLabel(films?.[0].times?.[0].startsAt ?? new Date().toISOString(), locale)}</h3>
      <ul>
        {films
          ? films.map((f) => (
              <li key={f.id}>
                <span className="still">
                  <Art src={f.backdropUrl ?? f.posterUrl} sizes="140px" />
                </span>
                <div>
                  <b>{f.title}</b>
                  <Times film={f} max={2} />
                </div>
              </li>
            ))
          : [0, 1, 2].map((i) => <li key={i} className="c-skel" />)}
      </ul>
    </section>
  );
}

export function MessageList({
  voice,
  showCallback,
  greeting,
  hits,
  stageId,
  onAgent,
  onFaq,
}: {
  voice: boolean;
  showCallback: boolean;
  greeting: string;
  hits: string[];
  stageId?: string;
  onAgent: () => void;
  onFaq: () => void;
}) {
  const ctx = useChatCtx();
  const { chat, t, reduced } = ctx;
  const hitSet = new Set(hits);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hits[0]) return;
    scroller.current
      ?.querySelector(`[data-msg="${CSS.escape(hits[0])}"]`)
      ?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  }, [hits, reduced]);
  const [stuck, setStuck] = useState(true);
  const [intro] = useState(() => chat.messages.length);

  const lastAssistantIdx = chat.messages.findLastIndex((m) => m.role !== "user");

  const turns = chat.messages.filter((m) => m.role === "user").length;
  const [seen, setSeen] = useState(turns);
  if (turns !== seen) {
    setSeen(turns);
    setStuck(true);
  }

  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !list.current || !stuck) return;
    const follow = () => {
      const to = restingScroll(el);
      if (el.scrollTop < to) el.scrollTop = to;
    };
    follow();
    const ro = new ResizeObserver(follow);
    ro.observe(list.current);
    return () => ro.disconnect();
  }, [stuck, chat.messages, chat.thinking, chat.error]);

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
          setStuck(el.scrollTop > restingScroll(el) - 48);
        }}
        className="c-log"
        role="log"
        aria-label={t.title}
      >
        <ul ref={list} className="c-msgs">
          <motion.li
            className={chat.messages.length ? "c-msg" : "c-msg c-hello"}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0.12 : 0.7, ease: EASE, delay: reduced ? 0 : 0.2 }}
          >
            <div className="c-text">
              <p>{greeting}</p>
            </div>
            <p className="c-note">{t.poweredBy}</p>
            {chat.messages.length ? null : (
              <div className="c-start">
                <Tonight />
                <button
                  type="button"
                  className="c-action"
                  disabled={chat.busy}
                  onClick={() => chat.send({ message: t.mx.askBook, display: t.mx.actions.book })}
                >
                  {t.mx.actions.book}
                  <ArrowIcon />
                </button>
                <p className="c-mh">{t.mx.suggestTitle}</p>
                <ul className="c-asks">
                  {t.mx.suggestions.slice(0, 3).map((q) => (
                    <li key={q}>
                      <button
                        type="button"
                        disabled={chat.busy}
                        onClick={() => chat.send({ message: q })}
                      >
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="c-actions">
                  {(
                    [
                      [
                        t.mx.actions.offers,
                        () => chat.send({ message: t.mx.askOffers, display: t.mx.actions.offers }),
                      ],
                      [
                        t.mx.actions.bookings,
                        () =>
                          chat.send({ message: t.mx.askBookings, display: t.mx.actions.bookings }),
                      ],
                      [t.mx.actions.faq, onFaq],
                      [t.mx.agent, onAgent],
                    ] as const
                  ).map(([label, go]) => (
                    <button key={label} type="button" disabled={chat.busy} onClick={go}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.li>
          {chat.messages.map((m, i) => (
            <Message
              key={m.key ?? m.id}
              m={m}
              isLast={i === lastAssistantIdx}
              voice={voice}
              delay={delayOf(i)}
              hit={hitSet.has(m.id)}
              staged={m.id === stageId}
              onAgent={onAgent}
            />
          ))}
          {showCallback ? (
            <li>
              <CallbackForm />
            </li>
          ) : null}
        </ul>
        {chat.thinking || chat.staffTyping ? (
          <div className="c-typing">
            <Aisle total={9} at={null} label={chat.thinking ? t.thinking : t.staff} />
            {chat.thinking ? null : <span aria-hidden>{t.staff}</span>}
          </div>
        ) : null}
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
                top: restingScroll(scroller.current),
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
