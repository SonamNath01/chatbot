"use client";
import { useEffect, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import type { PriceBreakdown } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { Sheet } from "@/components/ui";
import { inr, showDate, showTime, type ShowInfo } from "./format";
import { HoldTimer } from "./hold-timer";
import type { PendingPayment } from "./payment-sheet";

export type Method = "online" | "upi" | "split" | "counter";
export interface PayOptions {
  counter: { enabled: boolean; holdMinutes: number };
  split: { enabled: boolean; maxShares: number };
}
type Upi = { uri: string | null; apps: { id: string; href: string }[]; qrSvg: string | null };

const Dots = () => (
  <span className="bk-dots" aria-hidden>
    <i />
    <i />
    <i />
  </span>
);

const APP_NAMES: Record<string, string> = {
  gpay: "GPay",
  phonepe: "PhonePe",
  paytm: "Paytm",
  any: "UPI",
};

/** Read-back, payment method and payment status, all before and after the charge. */
export function ReviewSheet({
  open,
  onClose,
  t,
  locale,
  show,
  b,
  contact,
  options,
  failed,
  holdExpiresAt,
  onStart,
  upiFor,
  onPaid,
}: {
  open: boolean;
  onClose: () => void;
  t: BookingMessages;
  locale: Locale;
  show: ShowInfo;
  b: PriceBreakdown | null;
  contact: string;
  options: PayOptions;
  failed: boolean;
  holdExpiresAt: string | null;
  onStart: (method: Method, shares: number) => Promise<void>;
  upiFor: PendingPayment | null;
  onPaid: (bookingId: string, token: string) => void;
}) {
  const c = t.checkout;
  const [method, setMethod] = useState<Method>("online");
  const [shares, setShares] = useState(2);
  const [busy, setBusy] = useState(false);
  const seats = b?.seats.length ?? 0;
  const total = b?.totalPaise ?? 0;

  const methods: { id: Method; title: string; body: string }[] = [
    { id: "online", title: c.methodOnline, body: c.methodOnlineBody },
    { id: "upi", title: c.methodUpi, body: c.methodUpiBody },
    ...(options.split.enabled && seats > 1
      ? [{ id: "split" as const, title: c.methodSplit, body: c.methodSplitBody }]
      : []),
    ...(options.counter.enabled
      ? [
          {
            id: "counter" as const,
            title: c.methodCounter,
            body: fmt(c.methodCounterBody, { min: options.counter.holdMinutes }),
          },
        ]
      : []),
  ];

  const go = async () => {
    setBusy(true);
    await onStart(method, Math.min(shares, seats)).finally(() => setBusy(false));
  };

  const [before, after] = c.statusFailedBody.split("{time}");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={upiFor ? c.methodUpi : failed ? c.statusFailed : c.review}
      hideTitle
    >
      {upiFor ? (
        <UpiPanel
          pending={upiFor}
          t={t}
          onPaid={() => onPaid(upiFor.bookingId, upiFor.accessToken)}
          onBack={onClose}
          isPaid={async () => {
            const r = await fetch(
              `/api/bookings/${upiFor.bookingId}?t=${encodeURIComponent(upiFor.accessToken)}`,
            );
            const j = (await r.json().catch(() => null)) as { booking?: { status: string } } | null;
            return j?.booking?.status === "paid";
          }}
        />
      ) : (
        <div className="bk-review">
          {failed ? (
            <div role="alert" className="bk-status" data-tone="failed">
              <StatusIcon tone="failed" />
              <div>
                <h2>{c.statusFailed}</h2>
                <p>
                  {before}
                  <HoldTimer
                    expiresAt={holdExpiresAt}
                    aria={t.heldAria}
                    className="bk-inline-timer"
                  />
                  {after}
                </p>
              </div>
            </div>
          ) : (
            <>
              <p className="bk-review-title" aria-hidden>
                {c.review}
              </p>
              <p className="text-fg-3 mt-1 text-[14px]">{c.reviewBody}</p>
            </>
          )}

          <dl className="bk-readback">
            <div>
              <dt>{show.film.title}</dt>
              <dd className="bk-num">
                {showDate(show.startsAt, locale)} · {showTime(show.startsAt)}
              </dd>
            </div>
            <div>
              <dt>
                {show.screen}, {show.cinema.name}
              </dt>
              <dd className="bk-num">{b?.seats.map((s) => s.label).join(", ")}</dd>
            </div>
            {b && b.fnb.length > 0 && (
              <div>
                <dt>{c.fnbTitle}</dt>
                <dd>{b.fnb.map((f) => `${f.label} × ${f.qty}`).join(", ")}</dd>
              </div>
            )}
            <div>
              <dt>{c.contactTitle}</dt>
              <dd className="bk-num">{contact}</dd>
            </div>
            <div className="bk-readback-total">
              <dt>{c.total}</dt>
              <dd className="bk-num">{inr(total)}</dd>
            </div>
          </dl>

          <fieldset className="bk-methods">
            <legend>{c.methodTitle}</legend>
            {methods.map((m) => (
              <label key={m.id} className="bk-method" data-on={method === m.id || undefined}>
                <input
                  type="radio"
                  name="method"
                  value={m.id}
                  checked={method === m.id}
                  onChange={() => setMethod(m.id)}
                />
                <span>
                  <b>{m.title}</b>
                  <span>{m.body}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {method === "split" && (
            <div className="bk-split-pick">
              <span>{c.splitWith}</span>
              <select
                value={shares}
                onChange={(e) => setShares(Number(e.target.value))}
                aria-label={c.splitWith}
              >
                {Array.from(
                  { length: Math.min(seats, options.split.maxShares) - 1 },
                  (_, i) => i + 2,
                ).map((n) => (
                  <option key={n} value={n}>
                    {fmt(c.people, { n })}
                  </option>
                ))}
              </select>
              <span className="text-fg-3 bk-num">
                {fmt(c.each, { amount: inr(Math.ceil(total / shares / 100) * 100) })}
              </span>
            </div>
          )}

          <button
            type="button"
            className="bk-cta mt-6"
            aria-busy={busy || undefined}
            disabled={!b}
            onClick={busy ? undefined : go}
          >
            {busy ? <Dots /> : null}
            {failed ? c.tryAgain : fmt(c.pay, { amount: inr(total) })}
          </button>
          <p className="bk-note bk-secure mt-3">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
              <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
            </svg>
            {c.methodOnlineBody}
          </p>
        </div>
      )}
    </Sheet>
  );
}

function StatusIcon({ tone }: { tone: "failed" | "pending" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      {tone === "failed" ? (
        <path d="M12 7.5v5.5m0 3.2v.3" strokeLinecap="round" />
      ) : (
        <path d="M12 7.5V12l3 2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** UPI: app buttons on phones, a QR on larger screens, and a live wait for the bank's confirmation. */
export function UpiPanel({
  pending,
  t,
  onPaid,
  onBack,
  isPaid,
}: {
  pending: PendingPayment;
  t: BookingMessages;
  onPaid: () => void;
  onBack: () => void;
  isPaid: () => Promise<boolean>;
}) {
  const c = t.checkout;
  const [upi, setUpi] = useState<Upi | null>(null);
  const [error, setError] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [phone] = useState(
    () => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches,
  );

  useEffect(() => {
    let alive = true;
    fetch("/api/payments/upi", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: pending.payment.orderId, token: pending.accessToken }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: Upi) => alive && setUpi(j))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [pending]);

  useEffect(() => {
    let done = false;
    const timer = setInterval(async () => {
      if (done || !(await isPaid().catch(() => false))) return;
      done = true;
      clearInterval(timer);
      onPaid();
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const simulate = async () => {
    setSimulating(true);
    await fetch("/api/payments/test/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: pending.payment.orderId, outcome: "success" }),
    }).catch(() => null);
  };

  return (
    <div className="bk-review">
      <p className="text-fg-3 text-[14px] font-[560]">{c.methodUpi}</p>
      <p className="bk-gw-amount">{inr(pending.amountPaise)}</p>
      {error ? (
        <div role="alert" className="bk-alert">
          <p>{c.upiNoQr}</p>
          <button type="button" className="bk-pill bk-sm" onClick={onBack}>
            {c.otherMethod}
          </button>
        </div>
      ) : !upi ? (
        <div className="bk-upi-qr" aria-hidden>
          <span className="bk-bone h-full" />
        </div>
      ) : pending.payment.provider === "test" ? (
        <div className="bk-status mt-5" data-tone="pending" role="status">
          <StatusIcon tone="pending" />
          <div>
            <h2>{c.upiDemo}</h2>
          </div>
        </div>
      ) : (
        <>
          {phone ? (
            <div className="bk-upi-apps">
              {upi.apps.map((a) => (
                <a key={a.id} href={a.href} className="bk-pill">
                  {fmt(c.upiOpen, { app: APP_NAMES[a.id] ?? a.id })}
                </a>
              ))}
            </div>
          ) : upi.qrSvg ? (
            <figure className="bk-upi-qr">
              {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URL */}
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(upi.qrSvg)}`}
                alt={c.upiScan}
                width={220}
                height={220}
              />
              <figcaption>{c.upiScan}</figcaption>
            </figure>
          ) : null}
          <div className="bk-status mt-5" data-tone="pending" role="status">
            <StatusIcon tone="pending" />
            <div>
              <h2>{c.upiWaiting}</h2>
              <p>{c.upiWaitingBody}</p>
            </div>
          </div>
        </>
      )}
      {pending.payment.provider === "test" && !error && (
        <button
          type="button"
          className="bk-pill mt-4 w-full justify-center"
          disabled={simulating}
          onClick={simulate}
        >
          {simulating ? <Dots /> : null}
          {c.upiSimulate}
        </button>
      )}
      <button type="button" className="bk-pill bk-sm mt-3" onClick={onBack}>
        {c.otherMethod}
      </button>
    </div>
  );
}
