"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "@/components/ui/toast";
import type { InboxItem, TranscriptMessage } from "@/lib/bot/handoff";
import type { CannedReplies } from "@/lib/admin/canned";
import type { CustomerPanel } from "@/lib/admin/customer";
import { LANG_LABEL, rupees } from "@/lib/admin/format";
import { routedTo, type AgentLang } from "@/lib/admin/routing";
import { fmtIST } from "@/lib/time";
import { AssistPanel } from "@/app/admin/(panel)/assist/panel";
import { alertsEnabled, chime, setAlertsEnabled, subscribeAlerts } from "./alerts";
import { Badge, Btn, EmptyState, Kbd, cx } from "./ui";

type Transcript = {
  conversation: {
    id: string;
    channel: string;
    status: "bot" | "waiting_human" | "human" | "closed";
    language: string;
    externalId: string | null;
    usedVoice: boolean;
    assignedStaffId: string | null;
    contact: { name?: string; phone?: string; email?: string } | null;
    lastBookingId: string | null;
    createdAt: string;
  };
  handoffs: {
    id: string;
    status: string;
    reason: string;
    trigger: string;
    requestedAt: string;
    acceptedAt: string | null;
    closedAt: string | null;
    callbackPhone: string | null;
  }[];
  messages: TranscriptMessage[];
};

const TABS = [
  { id: "open", label: "Open" },
  { id: "waiting", label: "Waiting" },
  { id: "active", label: "Live" },
  { id: "callback", label: "Callbacks" },
  { id: "closed", label: "Closed" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Answer within 2 minutes; past 5 it's a breach. */
const SLA_WARN = 120;
const SLA_BREACH = 300;

const cannedFor = (canned: CannedReplies, lang: string) =>
  canned[lang === "hi" || lang === "gu" ? lang : "en"] ?? [];

async function api<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error?.message ?? "That didn't go through. Try again.");
  return data as T;
}

function useNow(ms = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const raf = requestAnimationFrame(tick);
    const t = setInterval(tick, ms);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(t);
    };
  }, [ms]);
  return now;
}

const clock = (s: number) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function Inbox({
  me,
  initial,
  canned,
  languages,
}: {
  me: { userId: string; name: string };
  initial: InboxItem[];
  canned: CannedReplies;
  languages: Record<string, AgentLang[]>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("c");
  const [tab, setTab] = useState<Tab>("open");
  const [items, setItems] = useState(initial);
  const [loading, setLoading] = useState(false);
  const alerts = useSyncExternalStore(subscribeAlerts, alertsEnabled, () => true);
  const now = useNow();

  const load = useCallback(
    async (t: Tab = tab) => {
      setLoading(true);
      try {
        setItems((await api<{ items: InboxItem[] }>(`/api/admin/inbox?status=${t}`)).items);
      } catch {
      } finally {
        setLoading(false);
      }
    },
    [tab],
  );

  useEffect(() => {
    const es = new EventSource("/api/admin/inbox/stream");
    let t: ReturnType<typeof setTimeout>;
    es.onmessage = (m) => {
      if (!["hello", "inbox"].includes((JSON.parse(m.data) as { type: string }).type)) return;
      clearTimeout(t);
      t = setTimeout(() => load(), 250);
    };
    return () => {
      clearTimeout(t);
      es.close();
    };
  }, [load]);

  const select = (id: string | null) => {
    const p = new URLSearchParams(params);
    if (id) p.set("c", id);
    else p.delete("c");
    router.replace(`${pathname}?${p}`, { scroll: false });
  };

  const waiting = items.filter((i) => i.handoffStatus === "waiting").length;
  const forYou = (i: InboxItem) =>
    routedTo(
      { language: i.language, waitingSeconds: now ? (now - Date.parse(i.requestedAt)) / 1000 : 0 },
      me.userId,
      languages,
    );
  const sorted = [...items].sort(
    (a, b) =>
      Number(b.handoffStatus === "waiting" && forYou(b)) -
      Number(a.handoffStatus === "waiting" && forYou(a)),
  );
  const toggleAlerts = async () => {
    const next = !alerts;
    setAlertsEnabled(next);
    if (next) {
      if (typeof Notification !== "undefined" && Notification.permission === "default")
        await Notification.requestPermission();
      chime();
    }
  };

  return (
    <div className="border-rule -mx-4 -my-6 grid h-[calc(100dvh-3.5rem)] md:-mx-8 md:-my-8 lg:h-dvh lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] xl:-mx-12">
      <aside
        className={cx("border-rule flex min-h-0 flex-col border-r", selected && "hidden lg:flex")}
        aria-label="Conversations"
      >
        <header className="border-rule border-b px-4 pt-5 pb-3 md:px-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="micro text-ink-3">Box office</p>
              <h1 className="font-display mt-1 text-[2.25rem] leading-none">Inbox</h1>
            </div>
            <button
              type="button"
              onClick={toggleAlerts}
              aria-pressed={alerts}
              className={cx(
                "inline-flex min-h-9 items-center gap-2 rounded-xs border px-2.5 text-[12.5px] font-medium transition-colors",
                alerts ? "border-ink text-ink" : "border-rule-strong text-ink-3 hover:border-ink-3",
              )}
            >
              <BellIcon on={alerts} />
              {alerts ? "Alerts on" : "Alerts off"}
            </button>
          </div>
          <p className="text-ink-2 mt-3 text-[13px]" aria-live="polite">
            {waiting ? (
              <>
                <span className="text-exit-ink font-mono tabular-nums">{waiting}</span> waiting for
                a person
              </>
            ) : (
              "Nobody waiting. The assistant has the floor."
            )}
          </p>
          <div
            role="tablist"
            aria-label="Filter conversations"
            className="mt-4 -mb-3 flex gap-4 overflow-x-auto"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  load(t.id);
                }}
                className={cx(
                  "relative shrink-0 pb-3 text-[13px] transition-colors",
                  tab === t.id ? "text-ink font-medium" : "text-ink-3 hover:text-ink",
                )}
              >
                {t.label}
                {tab === t.id && <span className="bg-exit absolute inset-x-0 bottom-0 h-[2px]" />}
              </button>
            ))}
          </div>
        </header>
        <ul
          className={cx(
            "min-h-0 flex-1 overflow-y-auto transition-opacity",
            loading && "opacity-60",
          )}
        >
          {sorted.map((i) => (
            <ListItem
              key={i.conversationId}
              item={i}
              forYou={i.handoffStatus === "waiting" && forYou(i)}
              now={now}
              active={i.conversationId === selected}
              mine={i.assignedStaffId === me.userId}
              onSelect={() => select(i.conversationId)}
            />
          ))}
          {!items.length && (
            <li>
              <EmptyState
                art="inbox"
                title={tab === "closed" ? "Nothing closed yet." : "All quiet in the foyer."}
                body={
                  tab === "callback"
                    ? "Out-of-hours callback requests land here."
                    : "When a customer asks for a person, they appear here with a chime."
                }
              />
            </li>
          )}
        </ul>
      </aside>
      <section
        className={cx("min-h-0 min-w-0", !selected && "hidden lg:block")}
        aria-label="Conversation"
      >
        {selected ? (
          <Thread
            key={selected}
            id={selected}
            me={me}
            canned={canned}
            onBack={() => select(null)}
            onChanged={() => load()}
          />
        ) : (
          <div className="bg-paper-2/50 grid h-full place-items-center">
            <EmptyState
              art="inbox"
              title="Pick a conversation."
              body="The full transcript loads here, live. Accept to take over; the customer sees you join."
            />
          </div>
        )}
      </section>
    </div>
  );
}

function SlaTimer({ item, now }: { item: InboxItem; now: number | null }) {
  if (item.handoffStatus !== "waiting" || now == null) return null;
  const s = (now - new Date(item.requestedAt).getTime()) / 1000;
  const tone = s >= SLA_BREACH ? "text-exit" : s >= SLA_WARN ? "text-caution" : "text-ink-2";
  return (
    <span
      className={cx("inline-flex items-center gap-1.5 font-mono text-[12px] tabular-nums", tone)}
      aria-label={`Waiting ${clock(s)}`}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeOpacity=".3" />
        <path
          d={arc(Math.min(1, s / SLA_BREACH))}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      </svg>
      {clock(s)}
    </span>
  );
}

function arc(f: number) {
  if (f >= 1) return "M6 1a5 5 0 1 1 -0.001 0";
  const a = f * 2 * Math.PI;
  return `M6 1A5 5 0 ${f > 0.5 ? 1 : 0} 1 ${6 + 5 * Math.sin(a)} ${6 - 5 * Math.cos(a)}`;
}

function ListItem({
  item,
  forYou,
  now,
  active,
  mine,
  onSelect,
}: {
  item: InboxItem;
  forYou: boolean;
  now: number | null;
  active: boolean;
  mine: boolean;
  onSelect: () => void;
}) {
  const status =
    item.handoffStatus === "waiting" ? (
      <Badge tone="exit">Waiting</Badge>
    ) : item.handoffStatus === "active" ? (
      <Badge tone={mine ? "ink" : "neutral"}>
        {mine ? "You" : (item.assignedStaffName ?? "Live")}
      </Badge>
    ) : item.handoffStatus === "callback" ? (
      <Badge tone="caution">Callback</Badge>
    ) : (
      <Badge>{item.handoffStatus === "returned" ? "Back to bot" : "Closed"}</Badge>
    );
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? "true" : undefined}
        className={cx(
          "border-rule relative flex w-full flex-col gap-1.5 border-b px-4 py-3.5 text-left transition-colors md:px-5",
          active ? "bg-paper-3" : "hover:bg-paper-2",
        )}
      >
        {active && <span aria-hidden className="bg-exit absolute inset-y-0 left-0 w-[2px]" />}
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{item.customer}</span>
          <SlaTimer item={item} now={now} />
          {item.handoffStatus !== "waiting" && (
            <span className="text-ink-3 font-mono text-[11px]">
              {fmtIST(item.lastMessage?.at ?? item.requestedAt, "HH:mm")}
            </span>
          )}
        </span>
        <span className="flex items-center gap-2">
          {status}
          <span className="micro text-ink-3">
            {item.channel === "whatsapp" ? "WhatsApp" : "Web"} ·{" "}
            {LANG_LABEL[item.language] ?? item.language}
          </span>
          {forYou && <Badge tone="go">Your language</Badge>}
        </span>
        <span className="text-ink-2 line-clamp-2 text-[13px]">
          <span className="text-ink-3">{item.reason}. </span>
          {item.lastMessage?.content}
        </span>
        {item.handoffStatus === "callback" && item.callbackPhone && (
          <span className="text-ink font-mono text-[12px]">Call {item.callbackPhone}</span>
        )}
      </button>
    </li>
  );
}

function Thread({
  id,
  me,
  canned,
  onBack,
  onChanged,
}: {
  id: string;
  me: { userId: string; name: string };
  canned: CannedReplies;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [t, setT] = useState<Transcript | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [showCustomer, setShowCustomer] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = useNow();

  const refresh = useCallback(
    () => api<Transcript>(`/api/admin/inbox/${id}`).then(setT, (e: Error) => setError(e.message)),
    [id],
  );

  useEffect(() => {
    refresh();
    const es = new EventSource(`/api/admin/inbox/${id}/stream`);
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as {
        type: string;
        who?: string;
        message?: {
          id: string;
          role: string;
          content: string;
          staffName?: string;
          cards?: unknown[];
          createdAt: string;
        };
      };
      if (e.type === "typing" && e.who === "user") {
        setTyping(true);
        clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTyping(false), 4000);
      }
      if (e.type === "message" && e.message) {
        const msg = e.message;
        if (msg.role === "user") {
          setTyping(false);
          chime();
        }
        setT((prev) =>
          prev && !prev.messages.some((x) => x.id === msg.id)
            ? {
                ...prev,
                messages: [
                  ...prev.messages,
                  {
                    id: msg.id,
                    role: msg.role as TranscriptMessage["role"],
                    content: msg.content,
                    cards: msg.cards ?? [],
                    staffName: msg.staffName ?? null,
                    language: null,
                    viaVoice: false,
                    createdAt: msg.createdAt,
                  },
                ],
              }
            : prev,
        );
      }
      if (e.type === "hello" || e.type === "conversation") refresh();
    };
    return () => {
      es.close();
      clearTimeout(typingTimer.current);
    };
  }, [id, refresh]);

  const count = t?.messages.length ?? 0;
  useEffect(() => {
    scroller.current?.scrollTo({
      top: scroller.current.scrollHeight,
      behavior: count > 1 ? "smooth" : "auto",
    });
  }, [count, typing]);

  const act = async (action: "accept" | "return" | "close", label: string) => {
    setBusy(action);
    try {
      await api(`/api/admin/inbox/${id}`, { action });
      toast({ title: label, tone: "success" });
      await refresh();
      onChanged();
    } catch (e) {
      toast({ title: (e as Error).message, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setBusy("reply");
    try {
      const m = await api<{ id: string; createdAt: string }>(`/api/admin/inbox/${id}`, {
        action: "reply",
        text,
      });
      setDraft("");
      setT((prev) =>
        prev && !prev.messages.some((x) => x.id === m.id)
          ? {
              ...prev,
              conversation: { ...prev.conversation, status: "human", assignedStaffId: me.userId },
              messages: [
                ...prev.messages,
                {
                  id: m.id,
                  role: "staff",
                  content: text,
                  cards: [],
                  staffName: me.name,
                  language: null,
                  viaVoice: false,
                  createdAt: m.createdAt,
                },
              ],
            }
          : prev,
      );
      onChanged();
    } catch (e) {
      toast({ title: (e as Error).message, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const onType = (v: string) => {
    setDraft(v);
    if (Date.now() - lastTyping.current > 3000) {
      lastTyping.current = Date.now();
      api(`/api/admin/inbox/${id}`, { action: "typing" }).catch(() => {});
    }
  };

  const groups = useMemo(() => {
    const out: { day: string; items: TranscriptMessage[] }[] = [];
    for (const m of t?.messages ?? []) {
      const d = fmtIST(m.createdAt, "EEE d MMM");
      if (out[out.length - 1]?.day !== d) out.push({ day: d, items: [] });
      out[out.length - 1].items.push(m);
    }
    return out;
  }, [t]);

  if (error)
    return (
      <EmptyState
        art="inbox"
        title="That conversation is gone."
        body={error}
        action={<Btn onClick={onBack}>Back to inbox</Btn>}
      />
    );
  if (!t) return <ThreadSkeleton />;

  const c = t.conversation;
  const open = t.handoffs.find((h) => ["waiting", "active", "callback"].includes(h.status));
  const mine = c.status === "human" && c.assignedStaffId === me.userId;
  const someoneElse = c.status === "human" && c.assignedStaffId && c.assignedStaffId !== me.userId;
  const closed = c.status === "closed";
  const name =
    c.contact?.name ||
    (c.channel === "whatsapp" && c.externalId
      ? `+${c.externalId.replace(/^\+/, "")}`
      : c.contact?.phone || "Web visitor");
  const waitedFor = open
    ? ((open.acceptedAt
        ? new Date(open.acceptedAt).getTime()
        : (now ?? Date.parse(open.requestedAt))) -
        new Date(open.requestedAt).getTime()) /
      1000
    : 0;

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="border-rule flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-3 md:px-6">
          <button
            type="button"
            onClick={onBack}
            className="text-ink-2 hover:text-ink -ml-1 inline-flex min-h-10 items-center gap-1 text-[13px] lg:hidden"
            aria-label="Back to conversations"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            Inbox
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="font-display truncate text-[26px] leading-tight">{name}</h2>
            <p className="micro text-ink-3 mt-0.5 truncate">
              {c.channel === "whatsapp" ? "WhatsApp" : "Web chat"} ·{" "}
              {LANG_LABEL[c.language] ?? c.language}
              {c.usedVoice ? " · Used voice" : ""}{" "}
              <span className="hidden sm:inline">
                {" "}
                · Started {fmtIST(c.createdAt, "d MMM HH:mm")}
              </span>
              {open?.status === "waiting" && (
                <span
                  className={cx(
                    "sm:hidden",
                    waitedFor >= SLA_BREACH
                      ? "text-exit"
                      : waitedFor >= SLA_WARN
                        ? "text-caution"
                        : "",
                  )}
                >
                  {" "}
                  · Waiting {clock(waitedFor)}
                </span>
              )}
            </p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
            <Btn
              variant="ghost"
              onClick={() => setShowCustomer((v) => !v)}
              aria-expanded={showCustomer}
              aria-controls="customer-panel"
              className="2xl:hidden"
            >
              Customer
            </Btn>
            {open?.status === "waiting" && (
              <span
                className={cx(
                  "hidden font-mono text-[12px] tabular-nums sm:inline",
                  waitedFor >= SLA_BREACH
                    ? "text-exit"
                    : waitedFor >= SLA_WARN
                      ? "text-caution"
                      : "text-ink-2",
                )}
              >
                Waiting {clock(waitedFor)}
              </span>
            )}
            {!mine && !closed && (
              <Btn
                variant="accent"
                onClick={() => act("accept", "You're in. The customer can see you.")}
                disabled={!!busy}
              >
                {busy === "accept" ? "Joining…" : someoneElse ? "Take over" : "Accept"}
              </Btn>
            )}
            {(mine || someoneElse || c.status === "waiting_human") && (
              <Btn onClick={() => act("return", "Handed back to the assistant.")} disabled={!!busy}>
                {busy === "return" ? (
                  "Handing back…"
                ) : (
                  <>
                    <span className="sm:hidden">To bot</span>
                    <span className="hidden sm:inline">Hand back to bot</span>
                  </>
                )}
              </Btn>
            )}
            {!closed && (
              <Btn
                variant="ghost"
                onClick={() =>
                  act(
                    "close",
                    open?.status === "callback" ? "Marked as called back." : "Conversation closed.",
                  )
                }
                disabled={!!busy}
              >
                {open?.status === "callback" ? "Called back" : "Close"}
              </Btn>
            )}
          </div>
        </header>

        {open && (
          <div className="border-rule bg-paper-2 flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-4 py-2 text-[13px] md:px-6">
            <span>
              <span className="micro text-ink-3 mr-2">Why</span>
              {open.reason}
            </span>
            {open.callbackPhone && (
              <a
                href={`tel:${open.callbackPhone}`}
                className="decoration-rule-strong hover:decoration-ink font-mono underline underline-offset-4"
              >
                {open.callbackPhone}
              </a>
            )}
            {c.contact?.email && <span className="text-ink-2">{c.contact.email}</span>}
            {c.lastBookingId && (
              <a
                href={`/admin/bookings/${c.lastBookingId}`}
                className="text-ink-2 decoration-rule-strong hover:text-ink ml-auto underline underline-offset-4"
              >
                Last booking
              </a>
            )}
          </div>
        )}

        <div
          ref={scroller}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-6"
          role="log"
          aria-live="polite"
          aria-label="Transcript"
        >
          <div className="mx-auto flex max-w-3xl flex-col gap-3">
            {groups.map((g) => (
              <div key={g.day} className="flex flex-col gap-3">
                <p className="micro bg-paper text-ink-3 sticky top-0 z-[1] mx-auto px-3">{g.day}</p>
                {g.items.map((m) => (
                  <Bubble key={m.id} m={m} />
                ))}
              </div>
            ))}
            {typing && (
              <div className="text-ink-3 flex items-center gap-2 text-[13px]" aria-live="polite">
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="bg-ink-3 size-1.5 animate-pulse rounded-full"
                      style={{ animationDelay: `${i * 160}ms` }}
                    />
                  ))}
                </span>
                Customer is typing
              </div>
            )}
          </div>
        </div>

        <footer className="border-rule border-t px-4 pt-3 pb-4 md:px-6">
          {closed ? (
            <p className="text-ink-3 py-2 text-center text-[13px]">
              This conversation is closed. If the customer writes again, the assistant picks it up.
            </p>
          ) : (
            <>
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1" aria-label="Canned replies">
                {cannedFor(canned, c.language).map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => setDraft(r.text.replace("{name}", me.name))}
                    className="border-rule-strong text-ink-2 hover:border-ink hover:text-ink shrink-0 rounded-xs border px-2.5 py-1 text-[12px] transition-colors active:scale-[0.98]"
                    lang={c.language === "hi" || c.language === "gu" ? c.language : undefined}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <label htmlFor="staff-reply" className="sr-only">
                  Reply as {me.name}
                </label>
                <textarea
                  id="staff-reply"
                  value={draft}
                  onChange={(e) => onType(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={Math.min(5, Math.max(1, draft.split("\n").length))}
                  maxLength={2000}
                  placeholder={mine ? `Reply as ${me.name}…` : "Write to take over the chat…"}
                  className="border-rule-strong bg-paper placeholder:text-ink-3 hover:border-ink-3 focus:border-ink min-h-11 flex-1 resize-none rounded-xs border px-3 py-2.5 text-[14px] leading-snug transition-colors focus:outline-none"
                />
                <Btn
                  type="submit"
                  variant="primary"
                  disabled={!draft.trim() || busy === "reply"}
                  className="min-h-11"
                >
                  {busy === "reply" ? "Sending…" : "Send"}
                </Btn>
              </form>
              <p className="text-ink-3 mt-2 hidden text-[11px] md:block">
                <Kbd>Enter</Kbd> to send · <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> for a new line ·{" "}
                {mine ? "You're live with the customer." : "Sending a reply accepts the chat."}
              </p>
            </>
          )}
        </footer>
      </div>
      <CustomerAside
        id={id}
        open={showCustomer}
        onClose={() => setShowCustomer(false)}
        onUse={setDraft}
      />
    </div>
  );
}

function CustomerAside({
  id,
  open,
  onClose,
  onUse,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  onUse: (text: string) => void;
}) {
  const [p, setP] = useState<CustomerPanel | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api<CustomerPanel>(`/api/admin/inbox/${id}/customer`).then(setP, () => setError(true));
  }, [id]);
  return (
    <aside
      id="customer-panel"
      aria-label="Customer"
      className={cx(
        "border-rule bg-paper fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto px-5 py-5 md:static md:z-auto md:w-[300px] md:shrink-0 md:border-l",
        open ? "block" : "hidden 2xl:block",
      )}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold">Customer</h3>
        <Btn size="sm" variant="ghost" onClick={onClose} className="2xl:hidden">
          Close
        </Btn>
      </div>
      <div className="mt-4 text-[13.5px]">
        <AssistPanel id={id} onUse={onUse} />
      </div>
      {error ? (
        <p className="text-exit-ink mt-4 text-[13px]">
          Couldn&apos;t load the customer. Reopen the chat to retry.
        </p>
      ) : !p ? (
        <div className="mt-4 flex flex-col gap-2" aria-busy>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="bg-paper-2 h-10 animate-pulse rounded-xs motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-6 text-[13.5px]">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
            <dt className="text-ink-3">Name</dt>
            <dd className="truncate">{p.name ?? "Not given"}</dd>
            <dt className="text-ink-3">Mobile</dt>
            <dd className="font-mono">{p.phone ?? "Not given"}</dd>
            {p.email && (
              <>
                <dt className="text-ink-3">Email</dt>
                <dd className="truncate">{p.email}</dd>
              </>
            )}
            <dt className="text-ink-3">Writes in</dt>
            <dd>{LANG_LABEL[p.language] ?? p.language}</dd>
            {p.preferredLanguage && (
              <>
                <dt className="text-ink-3">Prefers</dt>
                <dd>{LANG_LABEL[p.preferredLanguage] ?? p.preferredLanguage}</dd>
              </>
            )}
            <dt className="text-ink-3">Account</dt>
            <dd>{p.signedIn ? "Signed in" : "Guest"}</dd>
            <dt className="text-ink-3">Chats</dt>
            <dd className="font-mono tabular-nums">{p.chats}</dd>
          </dl>
          <section>
            <h4 className="micro text-ink-2 mb-2">Bookings</h4>
            {p.bookings.length === 0 ? (
              <p className="text-ink-3">No bookings found for this customer.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {p.bookings.map((b) => (
                  <li key={b.id}>
                    <a
                      href={`/admin/bookings/${b.id}`}
                      className="bg-paper-2 hover:bg-paper-3 block rounded-xs px-3 py-2 transition-colors"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] tracking-[0.04em]">{b.code}</span>
                        <Badge tone={b.status === "paid" ? "go" : "neutral"}>
                          {b.status.replace("_", " ")}
                        </Badge>
                      </span>
                      <span className="mt-1 block truncate">{b.film}</span>
                      <span className="text-ink-3 block font-mono text-[12px] tabular-nums">
                        {fmtIST(b.startsAt, "d MMM HH:mm")} · {b.seats}{" "}
                        {b.seats === 1 ? "seat" : "seats"} · {rupees(b.totalPaise)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h4 className="micro text-ink-2 mb-2">Consent</h4>
            <ul className="flex flex-col gap-2">
              {p.consent.map((c) => (
                <li key={c.purpose} className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className={cx(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      c.given ? "bg-go" : "bg-ink-3",
                    )}
                  />
                  <span>
                    {c.purpose}: {c.given ? "yes" : "no"}
                    <span className="text-ink-3 block text-[12px]">{c.note}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </aside>
  );
}

function Bubble({ m }: { m: TranscriptMessage }) {
  if (m.role === "system")
    return (
      <p className="text-ink-3 my-1 flex items-center gap-3 text-center text-[12.5px] font-medium">
        <span className="bg-rule h-px flex-1" />
        <span className="max-w-[80%]">{m.content}</span>
        <span className="bg-rule h-px flex-1" />
      </p>
    );
  const customer = m.role === "user";
  const staff = m.role === "staff";
  const cards = (m.cards as { kind?: string }[]).map((c) => c?.kind).filter(Boolean);
  return (
    <div
      className={cx(
        "flex max-w-[85%] flex-col gap-1 md:max-w-[70%]",
        customer ? "self-start" : "items-end self-end",
      )}
    >
      <span className="micro text-ink-3">
        {customer ? "Customer" : staff ? (m.staffName ?? "Staff") : "Assistant"} ·{" "}
        {fmtIST(m.createdAt, "HH:mm")}
        {m.viaVoice ? " · Voice" : ""}
      </span>
      {m.content && (
        <p
          className={cx(
            "px-3.5 py-2.5 text-[14px] leading-relaxed break-words whitespace-pre-wrap",
            customer
              ? "border-rule bg-paper-2 border"
              : staff
                ? "bg-ink text-paper"
                : "border-rule bg-paper text-ink-2 border",
          )}
        >
          {m.content}
        </p>
      )}
      {cards.length > 0 && (
        <span className="flex flex-wrap gap-1">
          {cards.map((k, i) => (
            <Badge key={i}>Card · {String(k).replace(/_/g, " ")}</Badge>
          ))}
        </span>
      )}
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div className="flex h-full flex-col" aria-busy="true" aria-label="Loading transcript">
      <div className="border-rule border-b px-6 py-4">
        <div className="bg-paper-2 h-7 w-48 animate-pulse" />
        <div className="bg-paper-2 mt-2 h-3 w-64 animate-pulse" />
      </div>
      <div className="flex flex-1 flex-col gap-4 px-6 py-8">
        {[60, 40, 70, 30].map((w, i) => (
          <div
            key={i}
            className={cx("bg-paper-2 h-12 animate-pulse", i % 2 ? "self-end" : "self-start")}
            style={{ width: `${w}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function BellIcon({ on }: { on: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path
        d="M3 8.5V5.5a3 3 0 016 0v3l1 1H2zM5 10.5h2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      {!on && <path d="M1.5 1.5l9 9" stroke="currentColor" strokeWidth="1.2" />}
    </svg>
  );
}
