"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { BookingView } from "@/lib/booking/lookup";
import { intervalAt } from "@/lib/booking/config";
import { fmt, type Locale } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { toast } from "@/components/ui";
import { Counter } from "./counter";
import type { FnbItem } from "./checkout";
import { inr, mmss, showDate, showTime } from "./format";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";

const post = async <T,>(url: string, body: unknown) => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return {
    ok: r.ok,
    json: (await r.json().catch(() => ({}))) as T & { error?: { message?: string } },
  };
};

const Dots = () => (
  <span className="bk-dots" aria-hidden>
    <i />
    <i />
    <i />
  </span>
);

/** Full-screen white card with a big QR for the door scanner; keeps the screen awake while open. */
export function DoorMode({
  open,
  onClose,
  qr,
  b,
  t,
}: {
  open: boolean;
  onClose: () => void;
  qr: string;
  b: BookingView;
  t: BookingMessages;
}) {
  useEffect(() => {
    if (!open) return;
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request(kind: "screen"): Promise<{ release(): Promise<void> }> };
    };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => {});
    document.documentElement.requestFullscreen?.().catch(() => {});
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const exit = () => !document.fullscreenElement && onClose();
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", exit);
    return () => {
      lock?.release().catch(() => {});
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", exit);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="bk-door" role="dialog" aria-modal="true" aria-label={t.ticket.showAtDoor}>
      <button type="button" className="bk-door-close" onClick={onClose} aria-label={t.map.close}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
        </svg>
      </button>
      {b.express && <p className="bk-door-express">{t.ticket.express}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- inline QR data URL */}
      <img src={qr} alt={b.code} className="bk-door-qr" />
      <p className="bk-door-code">{b.code}</p>
      <p className="bk-door-meta">
        {b.film.title} · {b.show.screenName} · {showTime(b.show.startsAt)}
      </p>
      <p className="bk-door-seats">{b.seats.map((s) => s.label).join("  ")}</p>
      <p className="bk-door-hint">{t.ticket.brightHint}</p>
    </div>,
    document.body,
  );
}

/** Friends' shares of a split booking with their payment links. */
export function SplitPanel({
  b,
  token,
  locale,
  t,
}: {
  b: BookingView;
  token: string | null;
  locale: Locale;
  t: BookingMessages;
}) {
  const x = t.extra;
  const [shares, setShares] = useState<
    { id: string; label: string | null; amountPaise: number; status: string; token: string }[]
  >([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/bookings/${b.id}/split${token ? `?t=${encodeURIComponent(token)}` : ""}`)
        .then((r) => r.json())
        .then((j) => alive && setShares(j.shares ?? []))
        .catch(() => {});
    load();
    const timer = setInterval(() => {
      setNow(Date.now());
      load();
    }, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [b.id, token]);
  const link = (s: { id: string; token: string }) =>
    `${window.location.origin}/${locale}/book/share/${s.id}?t=${encodeURIComponent(s.token)}`;
  const left = b.expiresAt ? new Date(b.expiresAt).getTime() - now : 0;
  return (
    <section className="bk-card-panel" aria-label={x.splitTitle}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="bk-h3">{x.splitTitle}</h2>
        <span className="bk-num text-fg-3 text-sm">{mmss(left)}</span>
      </div>
      <p className="text-fg-2 mt-2 text-sm">
        {fmt(x.splitBody, { time: b.expiresAt ? showTime(b.expiresAt) : "" })}
      </p>
      <ul className="bk-shares">
        {shares.map((s, i) => (
          <li key={s.id} data-paid={s.status === "paid" || undefined}>
            <span className="bk-num font-[650]">
              {s.label ?? i + 1} · {inr(s.amountPaise)}
            </span>
            <span className="bk-share-state">{s.status === "paid" ? x.paid : x.waiting}</span>
            {s.status !== "paid" && (
              <span className="flex gap-2">
                <button
                  type="button"
                  className="bk-pill bk-sm"
                  onClick={() =>
                    navigator.clipboard
                      ?.writeText(link(s))
                      .then(() => toast({ title: x.copied, tone: "success" }))
                      .catch(() => {})
                  }
                >
                  {x.copy}
                </button>
                <a
                  className="bk-pill bk-sm"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/?text=${encodeURIComponent(
                    fmt(x.shareText, {
                      film: b.film.title,
                      date: `${showDate(b.show.startsAt, locale)} ${showTime(b.show.startsAt)}`,
                      amount: inr(s.amountPaise),
                      url: link(s),
                    }),
                  )}`}
                >
                  {x.sendWa}
                </a>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Interval snacks from the ticket: own order, own payment, ready at the counter at the interval. */
export function SnacksPanel({
  b,
  token,
  menu,
  preShowMinutes,
  cutoffMinutes,
  t,
  onDone,
}: {
  b: BookingView;
  token: string | null;
  menu: FnbItem[];
  preShowMinutes: number;
  cutoffMinutes: number;
  t: BookingMessages;
  onDone: () => void;
}) {
  const k = t.ticket;
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const at = intervalAt(b.show.startsAt, b.film.runtimeMin, preShowMinutes);
  const [now] = useState(() => Date.now());
  const closed = now > at.getTime() - cutoffMinutes * 60_000;
  const items = Object.entries(qty)
    .filter(([, q]) => q > 0)
    .map(([itemId, q]) => ({ itemId, qty: q }));
  const total = items.reduce(
    (s, i) => s + (menu.find((m) => m.id === i.itemId)?.pricePaise ?? 0) * i.qty,
    0,
  );
  const placed = b.orders.filter((o) => o.kind === "snacks");

  const order = async () => {
    setBusy(true);
    const r = await post<{
      amountPaise: number;
      payment: PendingPayment["payment"];
      order: { id: string };
    }>(`/api/bookings/${b.id}/snacks`, { token: token ?? undefined, items }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast({ title: r?.json.error?.message ?? k.loadError, tone: "error" });
    setPending({
      bookingId: b.id,
      code: b.code,
      amountPaise: r.json.amountPaise,
      accessToken: token ?? "",
      payment: r.json.payment,
    });
  };

  return (
    <section className="bk-card-panel" aria-label={k.snacksTitle}>
      <h2 className="bk-h3">{k.snacksTitle}</h2>
      {placed.map((o) => (
        <p key={o.id} className="bk-applied">
          {fmt(k.snacksReady, { ref: o.label ?? "", time: showTime(at.toISOString()) })} ·{" "}
          {o.status === "paid" ? k.snacksPaid : k.snacksPending}
        </p>
      ))}
      {closed ? (
        <p className="text-fg-3 mt-3 text-sm">{k.snacksClosed}</p>
      ) : (
        <>
          <p className="text-fg-2 mt-2 text-sm">
            {fmt(k.snacksBody, { time: showTime(at.toISOString()) })}
          </p>
          <ul className="bk-snacks mt-4">
            {menu.map((m) => (
              <li key={m.id} data-on={(qty[m.id] ?? 0) > 0 || undefined}>
                <div className="min-w-0 flex-1">
                  <p className="font-[600]">{m.name}</p>
                  <p className="text-fg-3 truncate text-sm">{m.description}</p>
                </div>
                <span className="bk-num text-sm font-[600]">{inr(m.pricePaise)}</span>
                <Counter
                  value={qty[m.id] ?? 0}
                  max={10}
                  label={fmt(t.checkout.quantity, { item: m.name })}
                  less={fmt(t.map.less, { what: m.name })}
                  more={fmt(t.map.more, { what: m.name })}
                  onChange={(v) => setQty((x) => ({ ...x, [m.id]: v }))}
                />
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="bk-cta mt-5"
            disabled={!total}
            aria-busy={busy || undefined}
            onClick={busy ? undefined : order}
          >
            {busy ? <Dots /> : null}
            {fmt(k.snacksOrder, { amount: inr(total) })}
          </button>
        </>
      )}
      <PaymentSheet
        pending={pending}
        t={t}
        onPaid={() => {
          setPending(null);
          setQty({});
          onDone();
        }}
        onFailed={() => setPending(null)}
      />
    </section>
  );
}

/** Partial cancellations and show changes so far. */
export function ChangesList({ b, t }: { b: BookingView; t: BookingMessages["ticket"] }) {
  if (!b.changes.length) return null;
  return (
    <div>
      <h2 className="bk-h3">{t.changesTitle}</h2>
      <ul className="bk-changes">
        {b.changes.map((c, i) => (
          <li key={i}>
            <p className="font-[600]">
              {c.kind === "change"
                ? fmt(t.changeLine, { from: c.seatsOut.join(", "), to: c.seatsIn.join(", ") })
                : fmt(t.partialLine, { seats: c.seatsOut.join(", ") })}
            </p>
            <p className="text-fg-3 bk-num text-[13px]">
              {c.refundPaise > 0 && `+${inr(c.refundPaise)} · `}
              {c.chargePaise > 0 && `−${inr(c.chargePaise)} · `}
              {c.reference && fmt(t.reference, { ref: c.reference })}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
