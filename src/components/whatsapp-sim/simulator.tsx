"use client";

import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ReelIndicator } from "@/components/chat/reel";
import { RestartIcon, SendIcon } from "@/components/chat/icons";
import { spring, stillCut } from "@/lib/motion";
import type { WABody, WAInteractive } from "@/lib/whatsapp/payloads";
import { newSimPhone } from "@/lib/whatsapp/simulator";
import { BotBubble, isTestPay, UserBubble, type BubbleHandlers, type Item } from "./bubbles";

type Row = { id: string; dir: "in" | "out"; at: string; payload: unknown };
type Conv = { id: string; status: string; language: string } | null;
type ListSheet = { item: Item; list: Extract<WAInteractive, { type: "list" }> };
type PaySheet = {
  url: string;
  label: string;
  state: "idle" | "paying" | "declining" | "paid" | "failed" | "error";
  message?: string;
};

const STORE = "ivl:wa-sim:phone";
const EXAMPLES = [
  "Hi",
  "kal raat ni show ma 2 recliner seats che?",
  "mujhe kal ke liye 3 tickets chahiye Surat mein",
  "આજે સાંજે કયા શો છે?",
  "Cancel my booking",
];
const stamp = () => Date.now();
const pretty = (d: string) => `+${d.slice(0, 2)} ${d.slice(2, 7)} ${d.slice(7)}`;

function toItem(r: Row): Item | null {
  if (r.dir === "in") {
    const m = (
      r.payload as {
        entry?: { changes?: { value?: { messages?: Record<string, unknown>[] } }[] }[];
      }
    ).entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (!m) return null;
    const it = m.interactive as
      { list_reply?: { title: string }; button_reply?: { title: string } } | undefined;
    const text =
      (m.text as { body?: string } | undefined)?.body ??
      it?.list_reply?.title ??
      it?.button_reply?.title ??
      "";
    return {
      id: r.id,
      at: r.at,
      dir: "in",
      raw: r.payload,
      user: {
        text,
        wamid: String(m.id),
        via: it?.list_reply ? "list" : it?.button_reply ? "button" : undefined,
      },
    };
  }
  if ((r.payload as { status?: string }).status) return null;
  return { id: r.id, at: r.at, dir: "out", raw: r.payload, bot: r.payload as WABody };
}

const summary = (i: Item) => {
  if (i.user) return i.user.via ? `${i.user.via}_reply` : "text";
  const b = i.bot!;
  return b.type === "interactive"
    ? `interactive.${b.interactive.type}`
    : b.type === "template"
      ? `template.${b.template.name}`
      : b.type;
};

export function Simulator({
  gateway,
  graphLive,
}: {
  gateway: "razorpay" | "test";
  graphLive: boolean;
}) {
  const reduced = useReducedMotion();
  const [phone, setPhone] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [conv, setConv] = useState<Conv>(null);
  const [awaiting, setAwaiting] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [listSheet, setListSheet] = useState<ListSheet | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [pay, setPay] = useState<PaySheet | null>(null);
  const [copied, setCopied] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORE);
    const p = saved && /^9190000\d{5}$/.test(saved) ? saved : newSimPhone();
    localStorage.setItem(STORE, p);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhone(p);
  }, []);

  const load = useCallback(async () => {
    if (!phone) return;
    const r = await fetch(`/api/whatsapp/simulate?phone=${phone}`, { cache: "no-store" });
    if (!r.ok)
      throw new Error(
        r.status === 401 ? "Your session ended. Sign in again." : "Couldn't reach the simulator.",
      );
    const d = (await r.json()) as { thread: Row[]; conversation: Conv };
    setRows((prev) =>
      prev.length === d.thread.length && prev.at(-1)?.id === d.thread.at(-1)?.id ? prev : d.thread,
    );
    setConv(d.conversation);
  }, [phone]);

  useEffect(() => {
    if (!phone) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible")
        await load()
          .then(() => alive && setError(null))
          .catch((e: Error) => alive && setError(e.message));
      if (alive) timer = setTimeout(tick, awaiting ? 600 : 2500);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [phone, load, awaiting]);

  const items = useMemo(() => rows.map(toItem).filter((i): i is Item => !!i), [rows]);
  const reads = useMemo(
    () =>
      new Set(
        rows.flatMap((r) =>
          (r.payload as { status?: string; message_id?: string }).status === "read"
            ? [(r.payload as { message_id: string }).message_id]
            : [],
        ),
      ),
    [rows],
  );
  const botCount = items.filter((i) => i.bot).length;
  const lastBotAt = items.findLast((i) => i.bot)?.at;

  const baseline = useRef(0);
  useEffect(() => {
    if (awaiting === null) return;
    if (botCount > baseline.current || Date.now() - awaiting > 30_000) {
      const settle = setTimeout(() => setAwaiting(null), 900);
      return () => clearTimeout(settle);
    }
  }, [botCount, awaiting, lastBotAt]);

  useEffect(() => {
    scroller.current?.scrollTo({
      top: scroller.current.scrollHeight,
      behavior: reduced ? "auto" : "smooth",
    });
  }, [items.length, awaiting, reduced]);

  const post = async (
    message:
      | { kind: "text"; text: string }
      | { kind: "reply"; id: string; title: string; via: "list" | "button" },
  ) => {
    if (!phone) return;
    setError(null);
    baseline.current = botCount;
    setAwaiting(stamp());
    const r = await fetch("/api/whatsapp/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone, message }),
    }).catch(() => null);
    if (!r?.ok) {
      setAwaiting(null);
      const d = (await r?.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(d?.error?.message ?? "That didn't go through. Try again.");
      return;
    }
    load().catch(() => {});
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = draft.trim();
    if (!t || awaiting) return;
    setDraft("");
    post({ kind: "text", text: t });
  };

  const h: BubbleHandlers = {
    busy: !!awaiting,
    onReply: (id, title, via) => post({ kind: "reply", id, title, via }),
    onList: (item, list) => {
      setPick(null);
      setListSheet({ item, list });
    },
    onUrl: (url, label) => {
      if (isTestPay(url) && gateway === "test") setPay({ url, label, state: "idle" });
      else window.open(url, "_blank", "noopener,noreferrer");
    },
  };

  const sendPick = () => {
    const row = listSheet?.list.action.sections.flatMap((s) => s.rows).find((r) => r.id === pick);
    if (!row) return;
    setListSheet(null);
    post({ kind: "reply", id: row.id, title: row.title, via: "list" });
  };

  const doPay = async (outcome: "success" | "failure") => {
    if (!pay) return;
    setPay({ ...pay, state: outcome === "success" ? "paying" : "declining" });
    const r = await fetch("/api/whatsapp/simulate/pay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: pay.url, outcome }),
    }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as {
      status?: string;
      code?: string;
      error?: { message?: string };
    } | null;
    if (!r?.ok)
      return setPay({
        ...pay,
        state: "error",
        message: d?.error?.message ?? "The test gateway didn't respond.",
      });
    if (outcome === "failure") return setPay({ ...pay, state: "failed" });
    setPay({
      ...pay,
      state: "paid",
      message:
        d?.status === "seat_lost"
          ? "Seats were lost while paying. Refund issued."
          : `Booking ${d?.code ?? ""} confirmed.`,
    });
    baseline.current = botCount;
    setAwaiting(stamp());
    setTimeout(() => setPay(null), 1400);
  };

  const reset = () => {
    const p = newSimPhone();
    localStorage.setItem(STORE, p);
    setPhone(p);
    setRows([]);
    setConv(null);
    setSelected(null);
    setAwaiting(null);
    input.current?.focus();
  };

  const sel = items.find((i) => i.id === selected) ?? items.at(-1) ?? null;
  const t = reduced ? stillCut : spring.panel;

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-12 xl:gap-16">
      <div className="flex flex-col gap-4 self-start lg:sticky lg:top-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="micro text-ink-3">
            Test number{" "}
            <span className="text-ink ml-1">{phone ? pretty(phone) : "··· ····· ·····"}</span>
          </p>
          <div className="flex gap-2">
            <Pill on={false}>{graphLive ? "Captured, not sent" : "Capture only"}</Pill>
            <Pill on={gateway === "test"}>
              {gateway === "test" ? "Test gateway" : "Razorpay live"}
            </Pill>
          </div>
        </div>

        <section
          aria-label="Simulated phone"
          className="border-ink bg-ink relative mx-auto w-full max-w-[420px] rounded-[38px] border p-[9px] shadow-[var(--shadow-float)]"
        >
          <div className="bg-paper-2 relative flex h-[min(740px,calc(100dvh-48px))] min-h-[560px] flex-col overflow-hidden rounded-[30px]">
            <header className="border-rule bg-paper flex items-center gap-3 border-b px-4 pt-5 pb-3">
              <span
                aria-hidden
                className="bg-ink font-display text-paper grid size-10 shrink-0 place-items-center rounded-full text-[22px] italic"
              >
                i
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[22px] leading-none">Interval</p>
                <p className="micro text-ink-3 mt-1 flex items-center gap-1.5" aria-live="polite">
                  <span
                    className={clsx(
                      "inline-block size-1.5 rounded-full",
                      awaiting ? "bg-exit" : conv?.status === "human" ? "bg-go" : "bg-ink-3",
                    )}
                  />
                  {awaiting
                    ? "Replying"
                    : conv?.status === "human"
                      ? "Box office"
                      : conv?.status === "waiting_human"
                        ? "Waiting for staff"
                        : "Assistant"}
                  {conv?.language && <span className="text-ink-3">· {conv.language}</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-ink-2 hover:bg-paper-3 hover:text-ink focus-visible:outline-ink grid size-10 place-items-center transition-colors focus-visible:outline-2 active:scale-95"
                aria-label="Start a new chat with a fresh test number"
                title="New chat"
              >
                <RestartIcon />
              </button>
            </header>

            <div
              ref={scroller}
              className="flex-1 overflow-y-auto overscroll-contain px-3 py-4"
              role="log"
              aria-label="Conversation"
              aria-live="polite"
            >
              {!items.length && !awaiting ? (
                <div className="flex h-full flex-col justify-end gap-4 px-1 pb-2">
                  <div>
                    <p className="font-display text-[28px] leading-[1.05]">
                      Say hello.
                      <br />
                      <span className="text-ink-3 italic">The projector&rsquo;s on.</span>
                    </p>
                    <p className="text-ink-2 mt-2 text-[13.5px]">
                      Every reply here is the exact Cloud API payload the bot would send. Try a
                      line:
                    </p>
                  </div>
                  <ul className="flex flex-col items-start gap-2">
                    {EXAMPLES.map((ex) => (
                      <li key={ex}>
                        <button
                          type="button"
                          onClick={() => post({ kind: "text", text: ex })}
                          className="border-rule-strong bg-paper hover:border-ink focus-visible:outline-ink rounded-xs border px-3 py-2 text-left text-[13.5px] transition-[border-color,transform] focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98]"
                        >
                          {ex}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ol className="flex flex-col gap-2.5">
                  <AnimatePresence initial={false}>
                    {items.map((i) => (
                      <motion.li
                        key={i.id}
                        data-dir={i.dir}
                        layout={!reduced}
                        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={t}
                        className={clsx(
                          "group relative flex items-end gap-1.5",
                          i.user && "flex-row-reverse",
                        )}
                      >
                        <div
                          className={clsx(
                            "min-w-0",
                            i.user ? "max-w-[80%]" : "w-[86%] max-w-[300px]",
                            sel?.id === i.id && "[&>div]:border-ink",
                          )}
                        >
                          {i.user ? (
                            <UserBubble item={i} read={reads.has(i.user.wamid)} />
                          ) : (
                            <BotBubble item={i} h={h} />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(i.id)}
                          aria-pressed={sel?.id === i.id}
                          aria-label={`Inspect ${summary(i)} payload`}
                          className={clsx(
                            "hover:bg-paper-3 focus-visible:outline-ink mb-1 grid h-7 w-8 shrink-0 place-items-center font-mono text-[11px] transition-[opacity,background-color,color] focus-visible:opacity-100 focus-visible:outline-2",
                            sel?.id === i.id
                              ? "text-ink opacity-100"
                              : "text-ink-3 opacity-100 md:opacity-0 md:group-hover:opacity-100",
                          )}
                        >
                          {"{ }"}
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {awaiting && (
                    <motion.li
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="border-rule bg-paper w-fit border px-3"
                    >
                      <ReelIndicator label="Assistant is typing" />
                    </motion.li>
                  )}
                </ol>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="border-exit/30 bg-exit-wash text-exit-ink border-t px-4 py-2 text-[13px]"
              >
                {error}
              </p>
            )}

            <form
              onSubmit={submit}
              className="border-rule bg-paper flex items-center gap-2 border-t p-2.5 pb-4"
            >
              <label htmlFor="wa-sim-input" className="sr-only">
                Message
              </label>
              <input
                ref={input}
                id="wa-sim-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                autoComplete="off"
                placeholder="Message Interval"
                className="border-rule-strong bg-paper-2 placeholder:text-ink-3 hover:border-ink-3 focus:border-ink focus:bg-paper min-h-11 min-w-0 flex-1 rounded-xs border px-3 text-[15px] focus:outline-none"
              />
              <motion.button
                whileTap={reduced ? undefined : { scale: 0.92 }}
                transition={spring.press}
                type="submit"
                disabled={!draft.trim() || !!awaiting}
                aria-label="Send message"
                className="bg-ink text-paper hover:bg-ink-2 focus-visible:outline-ink disabled:bg-rule-strong grid size-11 shrink-0 place-items-center rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <SendIcon />
              </motion.button>
            </form>

            <AnimatePresence>
              {listSheet && (
                <PhoneSheet
                  key="list"
                  title={listSheet.list.action.button}
                  onClose={() => setListSheet(null)}
                  t={t}
                >
                  <div className="max-h-[52vh] overflow-y-auto">
                    {listSheet.list.action.sections.map((s, si) => (
                      <fieldset key={si} className="border-rule border-t first:border-t-0">
                        {s.title && (
                          <legend className="micro text-ink-3 px-5 pt-4 pb-1">{s.title}</legend>
                        )}
                        {s.rows.map((r) => (
                          <label
                            key={r.id}
                            className={clsx(
                              "hover:bg-paper-2 flex min-h-14 cursor-pointer items-center gap-3 px-5 py-2.5 transition-colors",
                              pick === r.id && "bg-exit-wash",
                            )}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="text-ink block text-[15px]">{r.title}</span>
                              {r.description && (
                                <span className="text-ink-3 mt-0.5 block text-[12.5px] leading-snug">
                                  {r.description}
                                </span>
                              )}
                            </span>
                            <input
                              type="radio"
                              name="wa-list"
                              value={r.id}
                              checked={pick === r.id}
                              onChange={() => setPick(r.id)}
                              className="accent-exit size-4 shrink-0"
                            />
                          </label>
                        ))}
                      </fieldset>
                    ))}
                  </div>
                  <div className="border-rule border-t p-3">
                    <button
                      type="button"
                      disabled={!pick}
                      onClick={sendPick}
                      className="bg-ink text-paper hover:bg-ink-2 focus-visible:outline-ink disabled:bg-rule-strong min-h-11 w-full rounded-xs text-[15px] font-medium transition-[background-color,transform] focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98]"
                    >
                      Send
                    </button>
                  </div>
                </PhoneSheet>
              )}
              {pay && (
                <PhoneSheet
                  key="pay"
                  title="Interval test gateway"
                  onClose={() => pay.state !== "paying" && setPay(null)}
                  t={t}
                >
                  <div className="px-5 pt-2 pb-5">
                    <p className="micro text-ink-3">Payment link</p>
                    <p className="mt-1 font-mono text-[34px] leading-none tracking-[-0.02em] tabular-nums">
                      {pay.label.replace(/^[^₹]*/, "") || pay.label}
                    </p>
                    <p className="text-ink-3 mt-3 truncate font-mono text-[11px]" title={pay.url}>
                      {pay.url}
                    </p>
                    <div className="border-rule-strong my-5 border-t border-dashed" aria-hidden />
                    {pay.state === "paid" ? (
                      <p role="status" className="text-go text-[15px]">
                        Paid. {pay.message} Ticket on its way.
                      </p>
                    ) : (
                      <>
                        {pay.state === "failed" && (
                          <p role="alert" className="text-exit-ink mb-3 text-[14px]">
                            Card declined. The bot will see a failed attempt; the link stays open.
                          </p>
                        )}
                        {pay.state === "error" && (
                          <p role="alert" className="text-exit-ink mb-3 text-[14px]">
                            {pay.message}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => doPay("success")}
                            disabled={pay.state === "paying" || pay.state === "declining"}
                            className="bg-exit hover:bg-exit-ink focus-visible:outline-ink min-h-11 flex-1 rounded-xs text-[15px] font-medium text-white transition-[background-color,transform] focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98] disabled:opacity-60"
                          >
                            {pay.state === "paying" ? "Paying…" : "Pay with test card"}
                          </button>
                          <button
                            type="button"
                            onClick={() => doPay("failure")}
                            disabled={pay.state === "paying" || pay.state === "declining"}
                            className="border-rule-strong hover:border-ink focus-visible:outline-ink min-h-11 rounded-xs border px-4 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
                          >
                            Decline
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </PhoneSheet>
              )}
            </AnimatePresence>
          </div>
        </section>
      </div>

      <Inspector
        items={items}
        sel={sel}
        onSelect={setSelected}
        copied={copied}
        onCopy={(s) =>
          navigator.clipboard.writeText(s).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          })
        }
      />
    </div>
  );
}

function Pill({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex h-6 items-center gap-1.5 rounded-xs border px-2 font-mono text-[11px] tracking-[0.06em] uppercase",
        on ? "border-go/40 text-go" : "border-rule-strong text-ink-2",
      )}
    >
      {children}
    </span>
  );
}

function PhoneSheet({
  title,
  onClose,
  children,
  t,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  t: object;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,button:not([disabled])")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <>
      <motion.div
        className="bg-ink/30 absolute inset-0 z-10"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        aria-hidden
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="border-ink bg-paper absolute inset-x-0 bottom-0 z-20 border-t"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={t}
      >
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <span
            aria-hidden
            className="bg-rule-strong absolute top-1.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full"
          />
          <p className="pt-2 text-[16px] font-semibold">{title}</p>
          <button
            type="button"
            onClick={onClose}
            className="micro text-ink-3 hover:text-ink focus-visible:outline-ink mt-2 min-h-9 px-2 focus-visible:outline-2"
          >
            Close
          </button>
        </div>
        {children}
      </motion.div>
    </>
  );
}

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
function JsonView({ value }: { value: unknown }) {
  const src = JSON.stringify(value, null, 2);
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of src.matchAll(TOKEN)) {
    if (m.index > last) out.push(src.slice(last, m.index));
    if (m[1])
      out.push(
        <span key={m.index} className={m[2] ? "text-ink-3" : "text-ink"}>
          {m[1]}
        </span>,
        m[2] ?? "",
      );
    else
      out.push(
        <span key={m.index} className="text-exit-ink">
          {m[0]}
        </span>,
      );
    last = m.index + m[0].length;
  }
  out.push(src.slice(last));
  return <>{out}</>;
}

function Inspector({
  items,
  sel,
  onSelect,
  copied,
  onCopy,
}: {
  items: Item[];
  sel: Item | null;
  onSelect: (id: string) => void;
  copied: boolean;
  onCopy: (s: string) => void;
}) {
  const wire = useRef<HTMLOListElement>(null);
  useEffect(() => {
    wire.current?.scrollTo({ top: wire.current.scrollHeight });
  }, [items.length]);
  return (
    <section aria-labelledby="wire-title" className="flex min-w-0 flex-col gap-6">
      <div>
        <div className="border-ink flex items-baseline justify-between gap-3 border-b pb-2">
          <h2 id="wire-title" className="font-display text-[28px] leading-none">
            The wire
          </h2>
          <span className="micro text-ink-3">{items.length} frames</span>
        </div>
        {items.length ? (
          <ol ref={wire} className="max-h-[260px] overflow-y-auto" aria-label="Payloads in order">
            {items.map((i, n) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => onSelect(i.id)}
                  aria-current={sel?.id === i.id}
                  className={clsx(
                    "border-rule hover:bg-paper-2 focus-visible:outline-ink grid min-h-10 w-full grid-cols-[3.5rem_3.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b px-1 text-left font-mono text-[12px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2",
                    sel?.id === i.id && "bg-paper-3",
                  )}
                >
                  <span className="text-ink-3 tabular-nums">
                    FR {String(n + 1).padStart(2, "0")}
                  </span>
                  <span className={i.dir === "in" ? "text-ink" : "text-exit-ink"}>
                    {i.dir === "in" ? "← IN" : "→ OUT"}
                  </span>
                  <span className="text-ink-2 truncate">{summary(i)}</span>
                  <span className="text-ink-3 tabular-nums">
                    {new Date(i.at).toLocaleTimeString("en-IN", {
                      hour12: false,
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-ink-3 py-6 text-[14px]">
            Nothing on the wire yet. Send a message from the phone and every webhook and Graph API
            call lands here.
          </p>
        )}
      </div>

      {sel && (
        <div className="border-rule bg-paper min-w-0 border">
          <div className="border-rule flex min-h-12 items-center justify-between gap-3 border-b px-4">
            <p className="micro text-ink-2 truncate">
              {sel.dir === "in"
                ? "Webhook · POST /api/whatsapp/webhook"
                : "Graph API · POST /{phone-number-id}/messages"}
            </p>
            <button
              type="button"
              onClick={() => onCopy(JSON.stringify(sel.raw, null, 2))}
              className="micro text-ink-2 hover:text-ink focus-visible:outline-ink min-h-9 shrink-0 px-2 transition-colors focus-visible:outline-2"
              aria-live="polite"
            >
              {copied ? "Copied" : "Copy JSON"}
            </button>
          </div>
          <pre className="text-ink-2 max-h-[520px] overflow-auto p-4 font-mono text-[12px] leading-[1.6] break-words whitespace-pre-wrap">
            <JsonView value={sel.raw} />
          </pre>
        </div>
      )}
    </section>
  );
}
