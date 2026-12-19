"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { BookingView } from "@/lib/booking/lookup";
import { fmt, INTL_LOCALE, type Locale } from "@/lib/i18n";
import type { CancellationQuote, CancellationTier } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { TicketStub } from "@/components/ticket";
import {
  Button,
  cn,
  Dialog,
  EmptyState,
  FrameCounter,
  Skeleton,
  toast,
  useStillCut,
  type ButtonState,
} from "@/components/ui";
import { inr, showDate, showTime } from "./format";

interface Data {
  booking: BookingView;
  qrDataUrl: string | null;
  cancellation: CancellationQuote;
}

export function TicketSkeleton() {
  return (
    <main aria-busy="true" className="mx-auto max-w-[1200px] px-5 py-10 md:px-16 md:py-14">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-6 h-16 w-full max-w-xl" />
      <Skeleton className="mt-3 h-5 w-72" />
      <div className="mt-10 flex flex-col md:flex-row">
        <Skeleton className="h-80 flex-1" />
        <Skeleton className="h-64 md:ml-0.5 md:h-80 md:w-60" />
      </div>
      <div className="mt-6 flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-11 w-36" />
        ))}
      </div>
    </main>
  );
}

const ICON: Record<string, string> = {
  pdf: "M4 2h6l3 3v9H4zM10 2v3h3M6.5 9.5L8.5 11.5 10.5 9.5M8.5 7v4.5",
  calendar: "M2.5 4h11v9.5h-11zM2.5 7h11M5.5 2.5v3M10.5 2.5v3",
  whatsapp:
    "M3 13l.8-2.6A5.5 5.5 0 1 1 6 12.4zM6.2 6.2c.2 1.6 1.9 3.3 3.6 3.6l.8-.9-1.1-.6-.5.4c-.6-.3-1.2-.9-1.5-1.5l.4-.5-.6-1.1z",
  resend: "M2 4.5h12v8H2zM2 4.5l6 4.5 6-4.5",
};

function Action({
  icon,
  children,
  href,
  onClick,
  download,
  state,
}: {
  icon: string;
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  download?: boolean;
  state?: ButtonState;
}) {
  const cls =
    "group inline-flex min-h-11 items-center gap-2.5 rounded-xs text-left leading-tight border border-rule px-4 text-[15px] transition-[border-color,background-color,transform] duration-200 hover:border-ink active:scale-[0.97] disabled:opacity-50";
  const body = (
    <>
      <svg
        viewBox="0 0 16 16"
        className="text-ink-3 group-hover:text-exit size-4 transition-colors"
        aria-hidden
      >
        <path
          d={ICON[icon]}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
      {children}
    </>
  );
  if (href)
    return (
      <a
        href={href}
        className={cls}
        download={download || undefined}
        target={download ? undefined : "_blank"}
        rel="noreferrer"
      >
        {body}
      </a>
    );
  return (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={state === "loading"}
      aria-busy={state === "loading" || undefined}
    >
      {body}
    </button>
  );
}

function PolicyWindows({
  tiers,
  quote,
  t,
}: {
  tiers: CancellationTier[];
  quote: CancellationQuote;
  t: BookingMessages["ticket"];
}) {
  const sorted = [...tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const last = sorted[sorted.length - 1]?.minHoursBefore ?? 0;
  const windows = [
    ...sorted.map((tier, i) => ({
      label:
        i === 0
          ? fmt(t.windowFull, { h: tier.minHoursBefore })
          : fmt(t.windowBetween, { from: sorted[i - 1].minHoursBefore, to: tier.minHoursBefore }),
      value: tier.refundPercent ? fmt(t.refundPct, { pct: tier.refundPercent }) : t.noCancel,
      fee: tier.feePerTicketPaise
        ? fmt(t.feePerTicket, { fee: inr(tier.feePerTicketPaise) })
        : null,
      active:
        quote.hoursBefore >= tier.minHoursBefore &&
        (i === 0 || quote.hoursBefore < sorted[i - 1].minHoursBefore),
    })),
    {
      label: fmt(t.windowNone, { h: last }),
      value: t.noCancel,
      fee: null,
      active: quote.hoursBefore > 0 && quote.hoursBefore < last,
    },
  ];
  return (
    <div>
      <p className="micro text-ink-3">{t.policyTitle}</p>
      <ol className="border-rule mt-4 grid grid-cols-3 border-y">
        {windows.map((w, i) => (
          <li
            key={i}
            className={cn(
              "relative flex flex-col gap-1 px-3 py-4 text-sm first:pl-0",
              i > 0 && "border-rule border-l",
              !w.active && "text-ink-3",
            )}
          >
            {w.active && (
              <span
                className="micro bg-exit absolute -top-[9px] left-3 px-1.5 text-white"
                aria-label={t.youAreHere}
              >
                {t.youAreHere}
              </span>
            )}
            <span className="micro">{w.label}</span>
            <span className={cn("font-mono text-base", w.active && "text-ink")}>{w.value}</span>
            {w.fee && <span className="text-xs">{w.fee}</span>}
          </li>
        ))}
      </ol>
      <p className="text-ink-3 mt-3 text-sm">{t.feeNote}</p>
    </div>
  );
}

function RefundTimeline({
  refund,
  locale,
  t,
}: {
  refund: NonNullable<BookingView["refund"]>;
  locale: Locale;
  t: BookingMessages["ticket"];
}) {
  const failed = refund.status === "failed";
  const steps = ["requested", "processing", failed ? "failed" : "processed"];
  const at = (s: string) => refund.timeline.find((x) => x.status === s)?.at;
  const when = (iso: string) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <p className="micro text-ink-3">{t.refundTitle}</p>
        <p className="tabular font-mono text-xl">{inr(refund.amountPaise)}</p>
      </div>
      <ol className="mt-5">
        {steps.map((s, i) => {
          const done = !!at(s);
          return (
            <li key={s} className="relative flex gap-4 pb-6 last:pb-0">
              {i < steps.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-4 bottom-0 left-[5px] w-px",
                    done && at(steps[i + 1]) ? "bg-go" : "bg-rule-strong",
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative mt-1 size-[11px] shrink-0 rounded-full border-[1.5px]",
                  done
                    ? s === "failed"
                      ? "border-caution bg-caution"
                      : "border-go bg-go"
                    : "border-rule-strong bg-paper",
                )}
              />
              <div className={cn(!done && "text-ink-3")}>
                <p className="font-medium">{t.refundStatus[s]}</p>
                {done && <p className="text-ink-3 tabular font-mono text-xs">{when(at(s)!)}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {refund.status !== "processed" && <p className="text-ink-3 mt-4 text-sm">{t.refundEta}</p>}
    </div>
  );
}

export function TicketView({
  bookingId,
  token,
  fresh,
  locale,
  t,
  tiers,
}: {
  bookingId: string;
  token: string | null;
  fresh: boolean;
  locale: Locale;
  t: BookingMessages;
  tiers: CancellationTier[];
}) {
  const k = t.ticket;
  const still = useStillCut();
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [torn, setTorn] = useState(!fresh);
  const [confirming, setConfirming] = useState(false);
  const [cancelState, setCancelState] = useState<ButtonState>("idle");
  const [resend, setResend] = useState<ButtonState>("idle");
  const [reload, setReload] = useState(0);
  const q = token ? `?t=${encodeURIComponent(token)}` : "";

  useEffect(() => {
    let alive = true;
    fetch(`/api/bookings/${bookingId}${q}`, { cache: "no-store" })
      .then(async (r) => {
        if (!alive) return;
        if (r.status === 404) return setState("missing");
        if (!r.ok) return setState("error");
        setData(await r.json());
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [bookingId, q, reload]);

  useEffect(() => {
    if (!fresh || state !== "ready") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("fresh");
    window.history.replaceState(window.history.state, "", url);
    const timer = setTimeout(() => setTorn(true), still ? 0 : 650);
    return () => clearTimeout(timer);
  }, [fresh, state, still]);

  const pending = data?.booking.status === "pending";
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setReload((n) => n + 1), 4000);
    return () => clearInterval(timer);
  }, [pending]);

  const doCancel = useCallback(async () => {
    setCancelState("loading");
    const r = await fetch(`/api/bookings/${bookingId}/cancel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: true, token: token ?? undefined }),
    }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (!r?.ok) {
      setCancelState("idle");
      setConfirming(false);
      return toast({ title: j?.error?.message ?? k.loadError, tone: "error" });
    }
    setCancelState("success");
    setTimeout(() => {
      setConfirming(false);
      setCancelState("idle");
      setReload((n) => n + 1);
      toast({ title: fmt(k.cancelled, { amount: inr(j.refundPaise ?? 0) }), tone: "success" });
    }, 600);
  }, [bookingId, token, k]);

  const doResend = async () => {
    if (!data) return;
    const via = [
      data.booking.contact.email && "email",
      data.booking.contact.phone && "whatsapp",
    ].filter(Boolean);
    setResend("loading");
    const r = await fetch(`/api/bookings/${bookingId}/resend`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ via, token: token ?? undefined }),
    }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as {
      email?: boolean;
      whatsapp?: boolean;
      error?: { message?: string };
    } | null;
    const sent = [j?.email && k.resendEmail, j?.whatsapp && k.resendWhatsapp]
      .filter(Boolean)
      .join(" + ");
    setResend("idle");
    toast(
      sent
        ? { title: fmt(k.resent, { channels: sent }), tone: "success" }
        : { title: j?.error?.message ?? k.resendFailed, tone: "warning" },
    );
  };

  if (state === "loading") return <TicketSkeleton />;
  if (state === "missing" || state === "error" || !data)
    return (
      <main className="mx-auto max-w-[1200px] px-5 md:px-16">
        <EmptyState
          art="ticket"
          className="py-28"
          title={state === "missing" ? k.notFoundTitle : k.loadError}
          body={state === "missing" ? k.notFoundBody : undefined}
          action={
            state === "missing" ? (
              <Link
                href={`/${locale}/bookings/lookup`}
                className="bg-ink text-paper hover:bg-ink-2 inline-flex h-11 items-center rounded-xs px-5 font-medium"
              >
                {k.findBooking}
              </Link>
            ) : (
              <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
                {k.retry}
              </Button>
            )
          }
        />
      </main>
    );

  const { booking: b, qrDataUrl, cancellation } = data;
  const live = b.status === "paid" || b.status === "checked_in";
  const voided = b.status === "cancelled" || b.status === "refunded";
  const dead = b.status === "expired" || b.status === "failed";
  const contact = [
    b.contact.phone && `+91 ${b.contact.phone.slice(-10, -5)} ${b.contact.phone.slice(-5)}`,
    b.contact.email,
  ]
    .filter(Boolean)
    .join(" · ");
  const title = {
    paid: k.paidTitle,
    checked_in: k.checkedInTitle,
    cancelled: k.cancelledTitle,
    refunded: k.cancelledTitle,
    pending: k.pendingTitle,
    expired: k.expiredTitle,
    failed: k.expiredTitle,
  }[b.status];
  const body = live
    ? contact
      ? fmt(k.paidBody, { contact })
      : k.paidBodyNoContact
    : voided
      ? k.cancelledBody
      : pending
        ? k.pendingBody
        : k.expiredBody;
  const seats = b.seats.map((s) => s.label);
  const share = fmt(k.shareText, {
    film: b.film.title,
    cinema: b.cinema.name,
    date: showDate(b.show.startsAt, locale),
    time: showTime(b.show.startsAt),
    seats: seats.join(" "),
    code: b.code,
  });
  const bd = b.breakdown;
  const nonRefundable = cancellation.paidPaise - cancellation.refundPaise - cancellation.feePaise;
  const rise = (i: number) =>
    still
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.12 } }
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.56, delay: 0.1 + i * 0.08, ease: [0.2, 0.7, 0.1, 1] as const },
        };

  return (
    <main id="main" className="mx-auto max-w-[1200px] px-5 py-10 md:px-16 md:py-14">
      <motion.div {...rise(0)} className="flex flex-wrap items-center justify-between gap-4">
        {live || pending ? (
          <FrameCounter step={4} total={4} labels={t.steps} />
        ) : (
          <span className="micro text-ink-3">{b.cinema.name}</span>
        )}
        <span className="micro text-ink-3 tabular">{b.code}</span>
      </motion.div>
      <motion.h1
        {...rise(1)}
        className={cn("font-display text-display-l mt-6 max-w-4xl", voided && "text-ink-2")}
      >
        {title}
      </motion.h1>
      <motion.p {...rise(2)} className="text-body-l text-ink-2 mt-4 max-w-xl">
        {body}
      </motion.p>

      {dead ? (
        <div className="mt-10">
          <Link
            href={`/${locale}/movies/${b.film.slug}`}
            className="bg-ink text-paper hover:bg-ink-2 inline-flex h-11 items-center rounded-xs px-5 font-medium"
          >
            {k.bookAgain}
          </Link>
        </div>
      ) : (
        <motion.div
          {...rise(3)}
          className="bg-paper-2 -mx-5 mt-10 px-5 py-10 md:-mx-16 md:mt-14 md:px-16 md:py-16"
        >
          <TicketStub
            title={b.film.title}
            cinema={`${b.cinema.name}, ${b.cinema.city}`}
            screen={b.show.screenName}
            startsAt={b.show.startsAt}
            format={b.show.format}
            language={b.show.language}
            seats={seats}
            code={b.code}
            serial={b.serial}
            totalPaise={b.totalPaise}
            qrDataUrl={qrDataUrl}
            status={b.status}
            refundPaise={b.refund?.amountPaise ?? null}
            torn={torn}
            locale={locale}
            labels={k.stub}
          />
        </motion.div>
      )}

      {live && (
        <motion.div
          {...rise(4)}
          className="mt-10 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap md:mt-16"
        >
          <Action icon="pdf" href={`/api/tickets/${b.id}/pdf${q}`} download>
            {k.pdf}
          </Action>
          <Action icon="calendar" href={`/api/tickets/${b.id}/ics${q}`} download>
            {k.calendar}
          </Action>
          <Action icon="whatsapp" href={`https://wa.me/?text=${encodeURIComponent(share)}`}>
            {k.whatsapp}
          </Action>
          {(b.contact.email || b.contact.phone) && (
            <Action icon="resend" onClick={doResend} state={resend}>
              {resend === "loading" ? "…" : k.resend}
            </Action>
          )}
        </motion.div>
      )}

      {!dead || b.refund ? (
        <motion.div
          {...rise(5)}
          className="border-rule mt-14 grid gap-12 border-t pt-10 md:grid-cols-2 md:gap-16"
        >
          <section aria-label={k.receipt}>
            <p className="micro text-ink-3">{k.receipt}</p>
            <dl className="mt-4 flex flex-col gap-2 text-sm">
              {[
                [`${t.checkout.tickets} × ${bd.seats.length}`, bd.ticketsPaise],
                ...bd.fnb.map((f) => [`${f.label} × ${f.qty}`, f.totalPaise] as const),
                ...(bd.discountPaise
                  ? [
                      [
                        `${t.checkout.discount} · ${bd.offer?.code ?? ""}`,
                        -bd.discountPaise,
                      ] as const,
                    ]
                  : []),
                [t.checkout.convenience, bd.convenienceFeePaise],
                [t.checkout.gstOnFee, bd.convenienceGstPaise],
              ].map(([label, paise]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-ink-2">{label}</dt>
                  <dd className={cn("tabular font-mono", Number(paise) < 0 && "text-go")}>
                    {Number(paise) < 0 ? `−${inr(-paise)}` : inr(Number(paise))}
                  </dd>
                </div>
              ))}
              <div className="border-rule mt-2 flex justify-between gap-4 border-t pt-3 text-base">
                <dt>{t.checkout.total}</dt>
                <dd className="tabular font-mono font-medium">{inr(b.totalPaise)}</dd>
              </div>
            </dl>
            <p className="text-ink-3 mt-4 text-xs">
              {fmt(k.bookedOn, { date: showDate(b.createdAt, locale) })}
              {b.payment?.method &&
                ` · ${fmt(k.paidVia, { method: b.payment.method === "test" ? t.checkout.testTitle : b.payment.method.toUpperCase() })}`}
            </p>
          </section>

          <section
            aria-label={b.refund ? k.refundTitle : k.policyTitle}
            className="flex flex-col gap-8"
          >
            {b.refund && <RefundTimeline refund={b.refund} locale={locale} t={k} />}
            {live && (
              <>
                <PolicyWindows tiers={tiers} quote={cancellation} t={k} />
                {cancellation.allowed ? (
                  <div>
                    <Button variant="outline" onClick={() => setConfirming(true)}>
                      {k.cancel}
                    </Button>
                  </div>
                ) : (
                  <p className="border-caution text-ink-2 border-l-2 pl-3 text-sm">
                    {k.cancelReasons[cancellation.reason ?? "too_late"]}
                  </p>
                )}
              </>
            )}
          </section>
        </motion.div>
      ) : null}

      <Dialog
        open={confirming}
        onClose={() => cancelState === "idle" && setConfirming(false)}
        title={k.cancelTitle}
        description={k.cancelBody}
      >
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-2">{k.youPaid}</dt>
            <dd className="tabular font-mono">{inr(cancellation.paidPaise)}</dd>
          </div>
          {nonRefundable > 0 && (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-2">{k.nonRefundable}</dt>
              <dd className="text-ink-3 tabular font-mono">−{inr(nonRefundable)}</dd>
            </div>
          )}
          {cancellation.feePaise > 0 && (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-2">{k.cancelFee}</dt>
              <dd className="text-ink-3 tabular font-mono">−{inr(cancellation.feePaise)}</dd>
            </div>
          )}
          <div className="border-rule-strong mt-2 flex items-end justify-between gap-4 border-t border-dashed pt-4">
            <dt>
              {k.youGet}
              <span className="micro text-ink-3 mt-1 block">
                {fmt(k.refundAt, { pct: cancellation.percent })}
              </span>
            </dt>
            <dd className="tabular font-mono text-3xl font-medium tracking-tight">
              {inr(cancellation.refundPaise)}
            </dd>
          </div>
        </dl>
        <div className="mt-7 flex flex-col gap-2">
          <Button variant="accent" size="lg" state={cancelState} onClick={doCancel}>
            {fmt(k.confirmCancel, { amount: inr(cancellation.refundPaise) })}
          </Button>
          <Button
            variant="outline"
            disabled={cancelState !== "idle"}
            onClick={() => setConfirming(false)}
          >
            {k.keep}
          </Button>
        </div>
      </Dialog>
    </main>
  );
}
