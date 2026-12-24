"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { type ComponentProps, useCallback, useEffect, useState } from "react";
import type { BookingView } from "@/lib/booking/lookup";
import { fmt, INTL_LOCALE, type Locale } from "@/lib/i18n";
import type { CancellationQuote, CancellationTier } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { TicketStub } from "@/components/ticket";
import { TicketLeave } from "@/components/site/visit";
import {
  Button,
  cn,
  Dialog,
  EmptyState,
  toast,
  useStillCut,
  type ButtonState,
} from "@/components/ui";
import { inr, showDate, showTime } from "./format";
import { SeatStage } from "./seat-stage";
import type { FnbItem } from "./snacks";
import { ChangesList, DoorMode, SnacksPanel, SplitPanel } from "./ticket-extras";

interface Data {
  booking: BookingView;
  qrDataUrl: string | null;
  cancellation: CancellationQuote;
  shareToken?: string;
  viewOnly?: boolean;
}

export function TicketSkeleton() {
  return (
    <div className="bk-page">
      <main aria-busy="true" className="bk-enjoy">
        <div className="bk-enjoy-head">
          <span className="bk-bone h-10! w-80!" />
          <span className="bk-bone mt-3 h-5! w-60!" />
        </div>
        <span className="bk-bone bk-ticket-stage h-[320px]!" />
      </main>
    </div>
  );
}

const ICON: Record<string, string> = {
  pdf: "M7 3h7l4 4v14H7zM14 3v4h4M12.5 11v6m-2.5-2.5 2.5 2.5 2.5-2.5",
  calendar: "M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4",
  whatsapp:
    "M4 20l1.2-3.8A8 8 0 1 1 8 19zM9 8.8c.3 2.3 2.7 4.8 5.2 5.2l1.2-1.3-1.6-.9-.8.6c-.9-.4-1.7-1.3-2.2-2.2l.6-.7-.9-1.6z",
  resend: "M3.5 6.5h17v11h-17zM3.5 6.5l8.5 6.5 8.5-6.5",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2",
  share: "M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12v8h14v-8",
  map: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  invoice: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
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
  const body = (
    <>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={ICON[icon]} />
      </svg>
      {children}
    </>
  );
  if (href)
    return (
      <a
        href={href}
        className="bk-action"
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
      className="bk-action"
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
      <h2 className="bk-h3">{t.policyTitle}</h2>
      <ol className="bk-windows">
        {windows.map((w, i) => (
          <li key={i} data-on={w.active || undefined}>
            {w.active && <span className="bk-now">{t.youAreHere}</span>}
            <span className="text-fg-3 text-[13px] font-[560]">{w.label}</span>
            <b>{w.value}</b>
            {w.fee && <span className="text-fg-3 text-xs">{w.fee}</span>}
          </li>
        ))}
      </ol>
      <p className="text-fg-3 mt-3 text-sm">{t.feeNote}</p>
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
        <h2 className="bk-h3">{t.refundTitle}</h2>
        <b className="text-[22px] font-[740]">{inr(refund.amountPaise)}</b>
      </div>
      <ol className="bk-timeline">
        {steps.map((s, i) => {
          const done = !!at(s);
          return (
            <li
              key={s}
              data-done={done || undefined}
              data-failed={(done && s === "failed") || undefined}
              data-line={(done && !!at(steps[i + 1])) || undefined}
            >
              <i aria-hidden />
              <div>
                <p className="font-[620]">{t.refundStatus[s]}</p>
                {done && <p className="text-fg-3 text-[13px]">{when(at(s)!)}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {refund.status !== "processed" && <p className="text-fg-3 mt-4 text-sm">{t.refundEta}</p>}
      {refund.reference && (
        <p className="text-fg-3 bk-num mt-2 text-[13px]">
          {fmt(t.reference, { ref: refund.reference })}
        </p>
      )}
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
  menu,
  opts,
  langs,
  visit,
}: {
  visit?: ComponentProps<typeof TicketLeave>["t"];
  bookingId: string;
  token: string | null;
  fresh: boolean;
  locale: Locale;
  t: BookingMessages;
  tiers: CancellationTier[];
  menu: FnbItem[];
  opts: { preShowMinutes: number; cutoffMinutes: number };
  langs: Record<string, string>;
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
  const [door, setDoor] = useState(false);
  const [pick, setPick] = useState<string[] | null>(null);
  const [partial, setPartial] = useState<{ key: string; quote: CancellationQuote } | null>(null);
  const q = token ? `?t=${encodeURIComponent(token)}` : "";
  const closeDoor = useCallback(() => setDoor(false), []);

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
  const allSeats = data?.booking.seats.map((s) => s.seatId) ?? [];
  const isPartial = !!pick && pick.length > 0 && pick.length < allSeats.length;
  const pickKey = isPartial ? pick.join(",") : "";
  useEffect(() => {
    if (!pickKey) return;
    let alive = true;
    fetch(`/api/bookings/${bookingId}/cancel/quote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: token ?? undefined, seatIds: pickKey.split(",") }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && j && setPartial({ key: pickKey, quote: j }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [pickKey, bookingId, token]);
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
      body: JSON.stringify({
        confirm: true,
        token: token ?? undefined,
        seatIds: isPartial ? pick : undefined,
      }),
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
  }, [bookingId, token, k, isPartial, pick]);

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
      <div className="bk-page">
        <main id="main" className="bk-wrap bk-solo">
          <EmptyState
            art="ticket"
            title={state === "missing" ? k.notFoundTitle : k.loadError}
            body={state === "missing" ? k.notFoundBody : undefined}
            action={
              state === "missing" ? (
                <Link href={`/${locale}/bookings/lookup`} className="bk-cta w-auto">
                  {k.findBooking}
                </Link>
              ) : (
                <button type="button" className="bk-pill" onClick={() => setReload((n) => n + 1)}>
                  {k.retry}
                </button>
              )
            }
          />
        </main>
      </div>
    );

  const { booking: b, qrDataUrl } = data;
  const cancellation = (partial?.key === pickKey && pickKey && partial.quote) || data.cancellation;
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
    pending:
      b.extras.payMode === "counter"
        ? k.reservedTitle
        : b.extras.payMode === "split"
          ? k.splitTitle
          : k.pendingTitle,
    expired: k.expiredTitle,
    failed: k.expiredTitle,
  }[b.status];
  const body = live
    ? contact
      ? fmt(k.paidBody, { contact })
      : k.paidBodyNoContact
    : voided
      ? b.show.status === "cancelled"
        ? k.cinemaCancelled
        : k.cancelledBody
      : pending && b.extras.payMode === "counter"
        ? fmt(k.reservedBody, {
            amount: inr(b.totalPaise),
            time: b.expiresAt ? showTime(b.expiresAt) : "",
            code: b.code,
          })
        : pending && b.extras.payMode === "split"
          ? k.splitBody
          : pending
            ? k.pendingBody
            : k.expiredBody;
  const maps = `https://www.google.com/maps/dir/?api=1&destination=${b.cinema.lat},${b.cinema.lng}`;
  const nativeShare = async () => {
    const view = data.shareToken ? `?t=${encodeURIComponent(data.shareToken)}` : "";
    const url = `${window.location.origin}/${locale}/bookings/${b.id}${view}`;
    if (navigator.share)
      return navigator.share({ title: b.film.title, text: share, url }).catch(() => {});
    await navigator.clipboard?.writeText(url).catch(() => {});
    toast({ title: k.shared, tone: "success" });
  };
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
          transition: { duration: 0.7, delay: 0.08 + i * 0.08, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <div className="bk-page">
      <main id="main">
        <SeatStage
          showId={b.show.id}
          film={b.film.backdropUrl}
          seats={allSeats}
          house={live && torn ? 0.55 : voided ? 0.3 : 0.05}
          frame={{ y: 0.56, zoom: 0.84 }}
          phone={{ y: 0.43 }}
          className="bk-enjoy"
        >
          <div className="bk-enjoy-head">
            <motion.h1 {...rise(1)} className={cn("bk-display", voided && "text-fg-2")}>
              {title}
            </motion.h1>
            <motion.p {...rise(2)} className="bk-lede">
              {body}
              {b.show.event && (
                <span className="bk-badge ml-3">
                  {t.extra.eventKinds[b.show.event] ?? t.extra.live}
                </span>
              )}
            </motion.p>
          </div>

          {dead ? (
            <div className="bk-enjoy-dead">
              <Link href={`/${locale}/movies/${b.film.slug}`} className="bk-cta w-auto">
                {k.bookAgain}
              </Link>
            </div>
          ) : (
            <motion.div
              className="bk-ticket-stage"
              data-stage-ui
              initial={still ? { opacity: 0 } : { opacity: 0, y: 40, rotateX: 18 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={
                still
                  ? { duration: 0.12 }
                  : { type: "spring", stiffness: 120, damping: 18, delay: 0.3 }
              }
            >
              <TicketStub
                title={b.film.title}
                cinema={`${b.cinema.name}, ${b.cinema.city}`}
                screen={b.show.screenName}
                startsAt={b.show.startsAt}
                format={b.show.format}
                language={langs[b.show.language] ?? b.show.language}
                seats={seats}
                code={b.code}
                serial={b.serial}
                totalPaise={b.totalPaise}
                qrDataUrl={qrDataUrl}
                image={b.film.posterUrl}
                status={b.status}
                refundPaise={b.refund?.amountPaise ?? null}
                torn={torn && !pending}
                locale={locale}
                labels={k.stub}
              />
            </motion.div>
          )}
        </SeatStage>

        <div className="bk-wrap">
          {live && b.express && b.status === "paid" && (
            <motion.p {...rise(4)} className="bk-express">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z" strokeLinejoin="round" />
              </svg>
              <b>{k.express}</b>
              <span>{k.expressBody}</span>
            </motion.p>
          )}

          {pending && b.extras.payMode === "split" && (
            <motion.div {...rise(5)} className="mt-8">
              <SplitPanel b={b} token={token} locale={locale} t={t} />
            </motion.div>
          )}

          {live && (
            <motion.div {...rise(5)} className="bk-actions">
              {qrDataUrl && b.status === "paid" && (
                <Action icon="qr" onClick={() => setDoor(true)}>
                  {k.showAtDoor}
                </Action>
              )}
              <Action icon="pdf" href={`/api/tickets/${b.id}/pdf${q}`} download>
                {k.pdf}
              </Action>
              <Action icon="calendar" href={`/api/tickets/${b.id}/ics${q}`} download>
                {k.calendar}
              </Action>
              <Action icon="whatsapp" href={`https://wa.me/?text=${encodeURIComponent(share)}`}>
                {k.whatsapp}
              </Action>
              <Action icon="share" onClick={nativeShare}>
                {k.share}
              </Action>
              <Action icon="map" href={maps}>
                {k.directions}
              </Action>
              {!data.viewOnly && (
                <Action icon="invoice" href={`/${locale}/bookings/${b.id}/invoice${q}`}>
                  {k.invoice}
                </Action>
              )}
              {(b.contact.email || b.contact.phone) && (
                <Action icon="resend" onClick={doResend} state={resend}>
                  {resend === "loading" ? (
                    <span className="bk-dots" aria-hidden>
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    k.resend
                  )}
                </Action>
              )}
            </motion.div>
          )}

          {live && b.status === "paid" && visit && (
            <TicketLeave
              bookingId={b.id}
              query={q}
              cinema={b.cinema}
              startsAt={b.show.startsAt}
              locale={locale}
              t={visit}
            />
          )}

          {!dead || b.refund ? (
            <motion.div {...rise(6)} className="bk-after">
              <section aria-label={k.receipt} className="bk-paper bk-receipt">
                <h2 className="bk-h3">{k.receipt}</h2>
                <dl className="bk-lines">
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
                    <div key={label} className={cn("bk-line", Number(paise) < 0 && "bk-save")}>
                      <dt>{label}</dt>
                      <dd>{Number(paise) < 0 ? `−${inr(-paise)}` : inr(Number(paise))}</dd>
                    </div>
                  ))}
                </dl>
                <div className="bk-total">
                  <span>{t.checkout.total}</span>
                  <b className="text-[24px]!">{inr(b.totalPaise)}</b>
                </div>
                <p className="text-fg-3 text-[13px]">
                  {fmt(k.bookedOn, { date: showDate(b.createdAt, locale) })}
                  {b.payment?.method &&
                    ` · ${fmt(k.paidVia, { method: b.payment.method === "test" ? t.checkout.testTitle : b.payment.method.toUpperCase() })}`}
                </p>
              </section>

              <section
                aria-label={b.refund ? k.refundTitle : k.policyTitle}
                className="bk-card-panel flex flex-col gap-8"
              >
                {b.refund && <RefundTimeline refund={b.refund} locale={locale} t={k} />}
                <ChangesList b={b} t={k} />
                {live && !data.viewOnly && (
                  <>
                    <PolicyWindows tiers={tiers} quote={cancellation} t={k} />
                    {cancellation.allowed ? (
                      <div className="flex flex-col gap-5">
                        {b.status === "paid" && (
                          <div>
                            <h3 className="font-[650]">{k.changeTitle}</h3>
                            <p className="text-fg-3 mt-1 text-sm">
                              {fmt(k.changeBody, {
                                fee: inr(
                                  Math.round(
                                    data.cancellation.feePaise / Math.max(1, b.seats.length),
                                  ),
                                ),
                              })}
                            </p>
                            <Link
                              href={`/${locale}/book/${b.show.id}?change=${b.id}${token ? `&t=${encodeURIComponent(token)}` : ""}`}
                              className="bk-pill mt-3"
                            >
                              {k.changeGo}
                            </Link>
                          </div>
                        )}
                        <div>
                          <button
                            type="button"
                            className="bk-pill bk-danger"
                            onClick={() => {
                              setPick(allSeats);
                              setConfirming(true);
                            }}
                          >
                            {k.cancel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="bk-warn mt-0!">
                        {k.cancelReasons[cancellation.reason ?? "too_late"]}
                      </p>
                    )}
                  </>
                )}
              </section>

              {b.status === "paid" && !data.viewOnly && menu.length > 0 && (
                <SnacksPanel
                  b={b}
                  token={token}
                  menu={menu}
                  preShowMinutes={opts.preShowMinutes}
                  cutoffMinutes={opts.cutoffMinutes}
                  t={t}
                  onDone={() => setReload((n) => n + 1)}
                />
              )}
            </motion.div>
          ) : null}
        </div>
      </main>

      {qrDataUrl && <DoorMode open={door} onClose={closeDoor} qr={qrDataUrl} b={b} t={t} />}

      <Dialog
        open={confirming}
        onClose={() => cancelState === "idle" && setConfirming(false)}
        title={k.cancelTitle}
        description={k.cancelBody}
      >
        {b.seats.length > 1 && (
          <fieldset className="bk-pick-seats">
            <legend>{k.chooseSeats}</legend>
            <div className="bk-best-cats flex-wrap">
              {b.seats.map((s) => {
                const on = pick?.includes(s.seatId) ?? true;
                return (
                  <button
                    key={s.seatId}
                    type="button"
                    className="bk-pill bk-sm bk-num"
                    aria-pressed={on}
                    disabled={cancelState !== "idle"}
                    onClick={() =>
                      setPick((p) => {
                        const cur = p ?? allSeats;
                        const next = on ? cur.filter((x) => x !== s.seatId) : [...cur, s.seatId];
                        return next.length ? next : cur;
                      })
                    }
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <p className="text-fg-3 mt-2 text-[13px]">{isPartial ? k.partialNote : k.allSeats}</p>
          </fieldset>
        )}
        {cancellation.windowEndsInMinutes != null && cancellation.windowEndsInMinutes > 0 && (
          <p className="bk-note mt-0! mb-2 text-left!">
            {fmt(k.windowLeft, {
              time:
                cancellation.windowEndsInMinutes >= 120
                  ? `${Math.floor(cancellation.windowEndsInMinutes / 60)} h`
                  : `${cancellation.windowEndsInMinutes} min`,
            })}
          </p>
        )}
        <dl className="bk-lines pt-0!">
          <div className="bk-line">
            <dt>{k.youPaid}</dt>
            <dd>{inr(cancellation.paidPaise)}</dd>
          </div>
          {nonRefundable > 0 && (
            <div className="bk-line">
              <dt>{k.nonRefundable}</dt>
              <dd className="text-fg-3!">−{inr(nonRefundable)}</dd>
            </div>
          )}
          {cancellation.feePaise > 0 && (
            <div className="bk-line">
              <dt>{k.cancelFee}</dt>
              <dd className="text-fg-3!">−{inr(cancellation.feePaise)}</dd>
            </div>
          )}
        </dl>
        <div className="bk-total items-end! border-dashed!">
          <span>
            {k.youGet}
            <small className="text-fg-3 mt-1 block text-[13px] font-[500]">
              {fmt(k.refundAt, { pct: cancellation.percent })}
            </small>
          </span>
          <b>{inr(cancellation.refundPaise)}</b>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            className="bg-coral! text-[#1d0a05]!"
            state={cancelState}
            onClick={doCancel}
          >
            {fmt(k.confirmCancel, { amount: inr(cancellation.refundPaise) })}
          </Button>
          <Button
            variant="ghost"
            disabled={cancelState !== "idle"}
            onClick={() => setConfirming(false)}
          >
            {k.keep}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
