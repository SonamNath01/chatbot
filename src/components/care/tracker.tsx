"use client";
import { motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, type ButtonState } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/field";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import type { ComplaintView } from "@/lib/care/complaints";
import type { RefundStep } from "@/lib/care/trackers";
import type { Locale } from "@/lib/i18n";
import type { CareMessages } from "@/messages/care";
import { Alert, Card, dateIN, fill, postJson } from "./ui";

interface RefundView {
  code: string;
  film: string;
  startsAt: string;
  status: string;
  refund: {
    amountPaise: number;
    failed: boolean;
    creditBy: string | null;
    steps: { step: RefundStep; at: string | null; done: boolean }[];
  } | null;
}

const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: p % 100 ? 2 : 0,
  }).format(p / 100);

function Steps({
  items,
  still,
}: {
  items: { label: string; done: boolean; sub?: string | null }[];
  still: boolean;
}) {
  const reached = items.filter((i) => i.done).length;
  return (
    <ol
      className="mt-6 grid gap-0 sm:grid-cols-[repeat(var(--n),1fr)]"
      style={{ "--n": items.length } as React.CSSProperties}
    >
      {items.map((s, i) => (
        <li key={s.label} className="relative flex gap-3 pb-5 sm:flex-col sm:pr-3 sm:pb-0">
          <span aria-hidden className="relative flex items-center sm:w-full">
            <span
              className={cn(
                "z-10 grid size-6 shrink-0 place-items-center rounded-full transition-colors duration-500",
                s.done
                  ? "bg-sage text-[#0d1a0c]"
                  : "bg-bg-2 shadow-[inset_0_0_0_1.5px_var(--color-line-2)]",
              )}
            >
              {s.done && (
                <svg
                  viewBox="0 0 24 24"
                  className="size-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                >
                  <path d="M5 12.5l4.2 4.2L19 7" />
                </svg>
              )}
            </span>
            {i < items.length - 1 && (
              <span className="bg-line-2 absolute top-6 left-3 h-[calc(100%+8px)] w-px sm:top-3 sm:left-6 sm:h-px sm:w-[calc(100%-24px)]">
                <motion.span
                  className="bg-sage absolute inset-0 origin-top sm:origin-left"
                  initial={still ? false : { scale: 0 }}
                  animate={{ scale: i < reached - 1 ? 1 : 0 }}
                  transition={{ duration: 0.7, delay: 0.15 * i, ease: [0.16, 1, 0.3, 1] }}
                />
              </span>
            )}
          </span>
          <span className="sm:mt-3">
            <span className={cn("block text-[15px] font-[620]", !s.done && "text-fg-3")}>
              {s.label}
            </span>
            {s.sub && <span className="text-fg-3 block text-[13.5px]">{s.sub}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Tracker({ t, locale }: { t: CareMessages; locale: Locale }) {
  const k = t.track;
  const params = useSearchParams();
  const still = useStillCut();
  const [tab, setTab] = useState<"complaint" | "refund">(
    params.get("tab") === "refund" ? "refund" : "complaint",
  );
  const [ref, setRef] = useState(params.get("ref") ?? "");
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [complaint, setComplaint] = useState<ComplaintView | null>(null);
  const [refund, setRefund] = useState<RefundView | null>(null);
  const [feedback, setFeedback] = useState<"yes" | "no" | null>(null);
  const [fbState, setFbState] = useState<"yes" | "no" | null>(null);
  const auto = useRef(false);

  const findComplaint = async (token?: string) => {
    setError(null);
    setState("loading");
    const r = await postJson<ComplaintView>(
      "/api/track/complaint",
      token ? { ref, token } : { ref, contact },
    );
    setState("idle");
    if (!r.ok) return setError(r.status === 429 ? t.complain.errors.rateLimited : k.notFound);
    setComplaint(r.data);
  };

  useEffect(() => {
    const token = params.get("t");
    if (auto.current || !token || !params.get("ref")) return;
    auto.current = true;
    void (async () => {
      const r = await postJson<ComplaintView>("/api/track/complaint", {
        ref: params.get("ref"),
        token,
      });
      if (r.ok) setComplaint(r.data);
      else setError(k.notFound);
    })();
  }, [params, k.notFound]);

  const findRefund = async () => {
    setError(null);
    setState("loading");
    const r = await postJson<RefundView>("/api/track/refund", { code, contact });
    setState("idle");
    if (!r.ok) return setError(r.status === 429 ? t.complain.errors.rateLimited : k.notFound);
    setRefund(r.data);
  };

  const sendFeedback = async (resolved: boolean) => {
    if (!complaint) return;
    setFbState(resolved ? "yes" : "no");
    const r = await postJson<ComplaintView>(`/api/complaints/${complaint.ref}/feedback`, {
      token: complaint.token,
      resolved,
    });
    setFbState(null);
    if (!r.ok) return setError(t.complain.errors.generic);
    setFeedback(resolved ? "yes" : "no");
    setComplaint(r.data);
  };

  const tabs = [
    ["complaint", k.complaintTab],
    ["refund", k.refundTab],
  ] as const;
  const statusIndex = complaint
    ? { open: 0, reopened: 1, acknowledged: 1, resolved: 2, closed: 2 }[complaint.status]
    : 0;

  return (
    <div className="flex flex-col gap-8">
      <div
        role="tablist"
        aria-label={k.title}
        className="bg-fg/6 rim inline-flex self-start rounded-full p-1"
      >
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            onClick={() => {
              setTab(id);
              setError(null);
            }}
            className={cn(
              "h-10 rounded-full px-5 text-[15px] font-[600] transition-[background-color,color] duration-300",
              tab === id ? "bg-fg text-bg" : "text-fg-2 hover:text-fg",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "complaint" ? (
        <section
          id="panel-complaint"
          role="tabpanel"
          aria-labelledby="tab-complaint"
          className="flex flex-col gap-8"
        >
          {!complaint && (
            <Card>
              <form
                noValidate
                className="grid items-start gap-5 md:grid-cols-[1fr_1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (ref.trim().length < 8 || contact.trim().length < 5)
                    return setError(k.notFound);
                  void findComplaint();
                }}
              >
                <Field
                  label={k.ref}
                  hint={k.refHint}
                  value={ref}
                  autoCapitalize="characters"
                  maxLength={40}
                  onChange={(e) => setRef(e.target.value.toUpperCase())}
                />
                <Field
                  label={k.contact}
                  value={contact}
                  autoComplete="tel"
                  maxLength={200}
                  onChange={(e) => setContact(e.target.value)}
                />
                <Button type="submit" state={state} className="md:mt-[30px]">
                  {k.find}
                </Button>
              </form>
            </Card>
          )}
          {error && <Alert>{error}</Alert>}
          {complaint && (
            <motion.div
              initial={still ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            >
              <Card data-testid="complaint-status">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="text-[clamp(24px,3vw,36px)] font-[800] tracking-[-0.03em] [font-stretch:118%] tabular-nums">
                    {complaint.ref}
                  </h2>
                  <span
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[14px] font-[620]",
                      complaint.status === "resolved" || complaint.status === "closed"
                        ? "bg-sage/15 text-sage"
                        : "bg-amber/15 text-amber",
                    )}
                  >
                    {t.statuses[complaint.status]}
                  </span>
                </div>
                <p className="text-fg-2 mt-2 text-[15px]">
                  {t.categories[complaint.category]} ·{" "}
                  {fill(k.raised, { date: dateIN(complaint.createdAt, locale, true) })}
                </p>
                <Steps
                  still={still}
                  items={[
                    {
                      label: t.statuses.open,
                      done: true,
                      sub: dateIN(complaint.createdAt, locale),
                    },
                    {
                      label: t.statuses.acknowledged,
                      done: statusIndex >= 1,
                      sub: complaint.acknowledgedAt
                        ? dateIN(complaint.acknowledgedAt, locale)
                        : fill(k.ackBy, { date: dateIN(complaint.ackDueAt, locale, true) }),
                    },
                    {
                      label: t.statuses.resolved,
                      done: statusIndex >= 2,
                      sub: complaint.resolvedAt
                        ? fill(k.resolvedOn, { date: dateIN(complaint.resolvedAt, locale) })
                        : fill(k.expected, { date: dateIN(complaint.expectedBy, locale) }),
                    },
                  ]}
                />
                {complaint.events.length > 0 && (
                  <section className="mt-8" aria-labelledby="updates-t">
                    <h3 id="updates-t" className="text-[16px] font-[650]">
                      {k.timeline}
                    </h3>
                    <ul className="mt-3 flex flex-col">
                      {complaint.events.map((e, i) => (
                        <li
                          key={i}
                          className="flex flex-col gap-1 py-3 shadow-[0_1px_0_var(--color-line)] last:shadow-none"
                        >
                          <span className="flex justify-between gap-4 text-[14.5px]">
                            <b className="font-[620]">
                              {k.events[e.kind as keyof typeof k.events] ?? e.kind}
                            </b>
                            <span className="text-fg-3 shrink-0 text-[13.5px]">
                              {dateIN(e.at, locale, true)}
                            </span>
                          </span>
                          {e.body && (
                            <span className="text-fg-2 text-[15px] whitespace-pre-line">
                              {e.body}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {complaint.canGiveFeedback && (
                  <div className="bg-fg/5 mt-8 flex flex-col gap-4 rounded-[18px] p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[16px] font-[650]">{k.wasResolved}</p>
                    <div className="flex flex-wrap gap-2.5">
                      <Button
                        variant="primary"
                        size="sm"
                        state={fbState === "yes" ? "loading" : "idle"}
                        disabled={!!fbState}
                        onClick={() => sendFeedback(true)}
                      >
                        {k.yes}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        state={fbState === "no" ? "loading" : "idle"}
                        disabled={!!fbState}
                        onClick={() => sendFeedback(false)}
                      >
                        {k.no}
                      </Button>
                    </div>
                  </div>
                )}
                {feedback && (
                  <div className="mt-6">
                    <Alert tone="ok">{feedback === "yes" ? k.thanks : k.reopened}</Alert>
                  </div>
                )}
              </Card>
            </motion.div>
          )}
        </section>
      ) : (
        <section
          id="panel-refund"
          role="tabpanel"
          aria-labelledby="tab-refund"
          className="flex flex-col gap-8"
        >
          <Card>
            <form
              noValidate
              className="grid items-start gap-5 md:grid-cols-[1fr_1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim().length < 4 || contact.trim().length < 5)
                  return setError(k.notFound);
                void findRefund();
              }}
            >
              <Field
                label={k.bookingCode}
                value={code}
                autoCapitalize="characters"
                maxLength={12}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <Field
                label={k.contact}
                value={contact}
                autoComplete="tel"
                maxLength={200}
                onChange={(e) => setContact(e.target.value)}
              />
              <Button type="submit" state={state} className="md:mt-[30px]">
                {k.find}
              </Button>
            </form>
          </Card>
          {error && <Alert>{error}</Alert>}
          {refund && (
            <motion.div
              initial={still ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            >
              <Card data-testid="refund-status">
                <p className="text-fg-3 text-[14px] tabular-nums">{refund.code}</p>
                <h2 className="mt-1 text-[clamp(22px,2.6vw,30px)] font-[760] tracking-[-0.02em] [font-stretch:112%]">
                  {refund.film}
                </h2>
                {refund.refund ? (
                  <>
                    <p className="text-amber mt-3 text-[17px] font-[650]">
                      {fill(k.refundAmount, { amount: inr(refund.refund.amountPaise) })}
                    </p>
                    <Steps
                      still={still}
                      items={refund.refund.steps.map((s) => ({
                        label: k.refundSteps[s.step],
                        done: s.done,
                        sub: s.at ? dateIN(s.at, locale) : null,
                      }))}
                    />
                    {refund.refund.failed ? (
                      <div className="mt-6">
                        <Alert>{k.refundFailed}</Alert>
                      </div>
                    ) : (
                      refund.refund.creditBy && (
                        <p className="text-fg-2 mt-6 text-[15px]">
                          {fill(k.creditBy, { date: dateIN(refund.refund.creditBy, locale) })}
                        </p>
                      )
                    )}
                  </>
                ) : (
                  <p className="text-fg-2 mt-3 text-[15.5px]">{k.refundNone}</p>
                )}
              </Card>
            </motion.div>
          )}
        </section>
      )}
    </div>
  );
}
