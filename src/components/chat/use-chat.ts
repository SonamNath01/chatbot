"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChatCard, ChatPlan, ChatStreamEvent, Language, QuickReply } from "@/lib/types";
import { ChatHttpError, streamChat, TokenSmoother } from "./stream";
import type { ChatPage, ConvStatus, SendInput, UiMessage } from "./types";

const CONV_KEY = "ivl:chat:conversation";
const CACHE_KEY = "ivl:chat:cache";
const CACHE_MAX = 60;

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

interface Cached {
  conversationId: string;
  status: ConvStatus;
  language: Language | null;
  messages: UiMessage[];
  quickReplies: QuickReply[];
  plan?: ChatPlan;
}

function readCache(): Cached | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const c = raw ? (JSON.parse(raw) as Cached) : null;
    return c && c.conversationId === localStorage.getItem(CONV_KEY) ? c : null;
  } catch {
    return null;
  }
}

interface HistoryMessage {
  id: string;
  role: UiMessage["role"] | "tool";
  content?: string;
  text?: string;
  cards?: ChatCard[];
  language?: Language | null;
  viaVoice?: boolean;
  staffName?: string | null;
  createdAt?: string;
}

export interface ChatError {
  message: string;
  retry: SendInput | null;
  offline?: boolean;
}

export function useChat(opts: {
  locale: "en" | "gu" | "hi";
  lang?: string;
  getPage: () => ChatPage;
  reducedMotion: boolean;
  onAssistantDone?: (m: UiMessage) => void;
}) {
  const [initial] = useState(() => {
    const cached = readCache();
    const id = typeof window !== "undefined" ? localStorage.getItem(CONV_KEY) : null;
    return (
      cached ??
      (id
        ? ({
            conversationId: id,
            status: "bot",
            language: null,
            messages: [],
            quickReplies: [],
          } satisfies Cached)
        : null)
    );
  });
  const [conversationId, setConversationId] = useState<string | null>(
    initial?.conversationId ?? null,
  );
  const [status, setStatus] = useState<ConvStatus>(initial?.status ?? "bot");
  const [language, setLanguage] = useState<Language | null>(initial?.language ?? null);
  const [messages, setMessages] = useState<UiMessage[]>(() =>
    (initial?.messages ?? []).map((m) =>
      m.status === "streaming" ? { ...m, status: "done" as const } : m,
    ),
  );
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>(initial?.quickReplies ?? []);
  const [plan, setPlan] = useState<ChatPlan>(initial?.plan ?? {});
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [staffTyping, setStaffTyping] = useState(false);
  const hydrated = true;
  const abortRef = useRef<AbortController | null>(null);
  const queueRef = useRef<SendInput[]>([]);
  const sendRef = useRef<((i: SendInput) => Promise<void>) | null>(null);
  const [queued, setQueued] = useState(0);
  const optsRef = useRef(opts);
  const messagesRef = useRef(messages);
  useEffect(() => {
    optsRef.current = opts;
    messagesRef.current = messages;
  });

  useEffect(() => {
    if (!hydrated || !conversationId) return;
    try {
      localStorage.setItem(CONV_KEY, conversationId);
      const settled = messages.filter((m) => m.status !== "streaming").slice(-CACHE_MAX);
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          conversationId,
          status,
          language,
          messages: settled,
          quickReplies,
          plan,
        } satisfies Cached),
      );
    } catch {}
  }, [hydrated, conversationId, status, language, messages, quickReplies, plan]);

  /**
   * Pulls the transcript. A fresh open takes it whole; a live connection, or a chat that moved on
   * meanwhile, only gains the staff and system messages it missed.
   */
  const syncHistory = useCallback(async (id: string, missedOnly = false) => {
    const before = messagesRef.current;
    try {
      const res = await fetch(`/api/chat/${id}`, { cache: "no-store" });
      if (res.status === 404) {
        localStorage.removeItem(CONV_KEY);
        localStorage.removeItem(CACHE_KEY);
        setConversationId(null);
        setMessages([]);
        setPlan({});
        return;
      }
      if (!res.ok) return;
      const j = (await res.json()) as {
        conversation?: { status?: ConvStatus; language?: Language };
        status?: ConvStatus;
        messages?: HistoryMessage[];
        quickReplies?: QuickReply[];
        plan?: ChatPlan;
      };
      const st = j.conversation?.status ?? j.status;
      if (st) setStatus(st);
      if (!missedOnly && j.conversation?.language) setLanguage(j.conversation.language);
      if (j.messages) {
        const saved = j.messages
          .filter(
            (m) =>
              m.role !== "tool" &&
              ((m.content ?? m.text ?? "").trim() || (m.cards?.length ?? 0) > 0),
          )
          .map((m) => ({
            id: m.id,
            role: m.role as UiMessage["role"],
            text: m.content ?? m.text ?? "",
            cards: m.cards ?? [],
            language: m.language ?? undefined,
            viaVoice: m.viaVoice,
            staffName: m.staffName ?? undefined,
            status: "done" as const,
            createdAt: m.createdAt ?? new Date().toISOString(),
          }));
        const pending = !!abortRef.current || queueRef.current.length > 0;
        setMessages((ms) => {
          if (!missedOnly && !pending && ms === before) return saved;
          const missed = saved.filter(
            (m) =>
              (m.role === "staff" || m.role === "system") && !ms.some((have) => have.id === m.id),
          );
          return missed.length ? [...ms, ...missed] : ms;
        });
      }
      if (j.quickReplies) setQuickReplies(j.quickReplies);
      if (j.plan && !abortRef.current) setPlan(j.plan);
    } catch {}
  }, []);

  const patch = (id: string, fn: (m: UiMessage) => UiMessage) =>
    setMessages((ms) => ms.map((m) => (m.id === id ? fn(m) : m)));

  const send = useCallback(
    async (input: SendInput) => {
      const text = input.message.trim();
      if ((!text && !input.action) || abortRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queueRef.current.push({ ...input, silent: true });
        if (!input.silent && (text || input.display))
          setMessages((ms) => [
            ...ms,
            {
              id: uid(),
              role: "user",
              text: input.display ?? text,
              cards: [],
              viaVoice: input.viaVoice,
              status: "done",
              queued: true,
              createdAt: new Date().toISOString(),
            },
          ]);
        setQueued(queueRef.current.length);
        return;
      }
      setError(null);
      setQuickReplies([]);
      const now = new Date().toISOString();
      if (!input.silent && (text || input.display)) {
        setMessages((ms) => [
          ...ms,
          {
            id: uid(),
            role: "user",
            text: input.display ?? text,
            cards: [],
            viaVoice: input.viaVoice,
            status: "done",
            createdAt: now,
          },
        ]);
      }
      const assistantId = uid();
      let created = false;
      const ensureAssistant = () => {
        if (created) return;
        created = true;
        setMessages((ms) => [
          ...ms,
          {
            id: assistantId,
            role: "assistant",
            text: "",
            cards: [],
            status: "streaming",
            createdAt: new Date().toISOString(),
          },
        ]);
      };
      let finalId = assistantId;
      const smoother = new TokenSmoother(
        (t) => patch(assistantId, (m) => ({ ...m, text: t })),
        optsRef.current.reducedMotion,
      );
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setBusy(true);
      setThinking(true);

      const body = {
        conversationId,
        message: text,
        language: language ?? undefined,
        locale: optsRef.current.locale,
        lang: optsRef.current.lang,
        page: optsRef.current.getPage(),
        viaVoice: !!input.viaVoice,
        action: input.action,
        display: input.display,
      };
      let gotDone = false;
      let gotContent = false;
      try {
        const events: AsyncIterable<ChatStreamEvent> = streamChat(body, ctrl.signal);
        for await (const ev of events) {
          switch (ev.type) {
            case "meta":
              setConversationId(ev.conversationId);
              setStatus(ev.status);
              setLanguage(ev.language);
              break;
            case "thinking":
              setThinking(true);
              break;
            case "token":
              setThinking(false);
              ensureAssistant();
              gotContent = true;
              smoother.push(ev.text);
              break;
            case "card":
              setThinking(false);
              ensureAssistant();
              gotContent = true;
              patch(assistantId, (m) => ({ ...m, cards: [...m.cards, ev.card] }));
              if (ev.card.kind === "handoff")
                setStatus(
                  ev.card.status === "joined"
                    ? "human"
                    : ev.card.status === "returned"
                      ? "bot"
                      : "waiting_human",
                );
              break;
            case "quick_replies":
              setQuickReplies(ev.replies);
              break;
            case "plan":
              setPlan(ev.plan);
              break;
            case "done":
              gotDone = true;
              finalId = ev.messageId || assistantId;
              setLanguage(ev.language);
              await smoother.finish();
              patch(assistantId, (m) => ({
                ...m,
                id: finalId,
                key: assistantId,
                status: "done",
                language: ev.language,
                lang: ev.lang,
                fallback: ev.fallback,
                unsure: ev.unsure,
                mood: ev.mood,
                source: ev.source,
                asOf: ev.asOf,
              }));
              break;
            case "error":
              throw new ChatHttpError(500, ev.message);
          }
        }
        if (!gotDone) {
          await smoother.finish();
          if (created) patch(assistantId, (m) => ({ ...m, status: "done" }));
        }
        if (created) {
          setMessages((ms) => {
            const done = ms.find((m) => m.id === finalId);
            if (done && (gotContent || done.text))
              queueMicrotask(() => optsRef.current.onAssistantDone?.(done));
            return ms;
          });
        }
      } catch (e) {
        smoother.cancel();
        if (ctrl.signal.aborted) {
          if (created) patch(assistantId, (m) => ({ ...m, status: "done" }));
        } else {
          setMessages((ms) =>
            ms.filter((m) => !(m.id === assistantId && !m.text && !m.cards.length)),
          );
          if (created) patch(assistantId, (m) => ({ ...m, status: "done" }));
          const offline = typeof navigator !== "undefined" && !navigator.onLine;
          setError({
            message: e instanceof ChatHttpError ? e.message : "",
            retry: { ...input, silent: true },
            offline,
          });
        }
      } finally {
        abortRef.current = null;
        setBusy(false);
        setThinking(false);
      }
    },
    [conversationId, language],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const flush = useCallback(async () => {
    if (!navigator.onLine || abortRef.current) return;
    setMessages((ms) => ms.map((m) => (m.queued ? { ...m, queued: false } : m)));
    for (let next = queueRef.current.shift(); next; next = queueRef.current.shift()) {
      setQueued(queueRef.current.length);
      await sendRef.current?.(next);
    }
    setQueued(0);
  }, []);

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  useEffect(() => {
    const on = () => void flush();
    addEventListener("online", on);
    return () => removeEventListener("online", on);
  }, [flush]);

  const reset = useCallback(async () => {
    abortRef.current?.abort();
    const id = conversationId;
    try {
      localStorage.removeItem(CONV_KEY);
      localStorage.removeItem(CACHE_KEY);
    } catch {}
    setConversationId(null);
    setMessages([]);
    setQuickReplies([]);
    setPlan({});
    setStatus("bot");
    setLanguage(null);
    setError(null);
    queueRef.current = [];
    setQueued(0);
    if (id) await fetch(`/api/chat/${id}/reset`, { method: "POST" }).catch(() => null);
  }, [conversationId]);

  const requestHandoff = useCallback(
    async (reason: string, callbackPhone?: string) => {
      if (!conversationId) {
        await send({ message: reason, action: { type: "request_handoff", payload: { reason } } });
        return { ok: true };
      }
      const res = await fetch(`/api/chat/${conversationId}/handoff`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason, callbackPhone }),
      }).catch(() => null);
      if (!res?.ok) return { ok: false };
      setQuickReplies([]);
      const j = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
      const callback = j.status === "callback" || !!callbackPhone;
      if (!callback) setStatus("waiting_human");
      if (j.status !== "already")
        setMessages((ms) => [
          ...ms,
          {
            id: uid(),
            role: "assistant",
            text: j.message ?? "",
            cards:
              callback || j.status === "waiting"
                ? [{ kind: "handoff", status: callback ? "callback" : "waiting" }]
                : [],
            status: "done",
            createdAt: new Date().toISOString(),
          },
        ]);
      return { ok: true };
    },
    [conversationId, send],
  );

  const addLocal = useCallback((m: Omit<UiMessage, "id" | "createdAt" | "status">) => {
    setMessages((ms) => [
      ...ms,
      { ...m, id: uid(), status: "done", createdAt: new Date().toISOString() },
    ]);
  }, []);

  return useMemo(
    () => ({
      conversationId,
      status,
      setStatus,
      language,
      setLanguage,
      queued,
      flush,
      messages,
      setMessages,
      quickReplies,
      plan,
      busy,
      thinking,
      error,
      setError,
      staffTyping,
      setStaffTyping,
      hydrated,
      send,
      stop,
      reset,
      syncHistory,
      requestHandoff,
      addLocal,
    }),
    [
      conversationId,
      status,
      language,
      queued,
      flush,
      messages,
      quickReplies,
      plan,
      busy,
      thinking,
      error,
      staffTyping,
      hydrated,
      send,
      stop,
      reset,
      syncHistory,
      requestHandoff,
      addLocal,
    ],
  );
}

export type ChatController = ReturnType<typeof useChat>;
