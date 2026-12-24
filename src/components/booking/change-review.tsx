"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fmt } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { EmptyState, toast } from "@/components/ui";
import { inr } from "./format";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";

interface Quote {
  allowed: boolean;
  reason?: string;
  seats: { label: string; pricePaise: number }[];
  oldNetPaise: number;
  newTicketsPaise: number;
  feePaise: number;
  diffPaise: number;
}
type Res = {
  status?: "payment_required" | "changed";
  amountPaise?: number;
  refundPaise?: number;
  payment?: PendingPayment["payment"];
  error?: { message?: string };
};

/** Last step of a show or seat change: the difference, then pay it or get it back. */
export function ChangeReview({
  bookingId,
  toShowId,
  token,
  locale,
  t,
}: {
  bookingId: string;
  toShowId: string;
  token: string | null;
  locale: string;
  t: BookingMessages;
}) {
  const x = t.change;
  const router = useRouter();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const tq = token ? `?t=${encodeURIComponent(token)}` : "";
  const ticket = `/${locale}/bookings/${bookingId}${tq}`;

  const call = (confirm: boolean) =>
    fetch(`/api/bookings/${bookingId}/change`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: token ?? undefined, toShowId, confirm }),
    }).then(async (r) => ({ ok: r.ok, json: await r.json().catch(() => ({})) }));

  useEffect(() => {
    call(false)
      .then((r) => (r.ok ? setQuote(r.json) : setError(r.json.error?.message ?? x.notAllowed)))
      .catch(() => setError(t.ticket.loadError));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async () => {
    setBusy(true);
    const r = await call(true).catch(() => null);
    const j = (r?.json ?? {}) as Res;
    if (!r?.ok) {
      setBusy(false);
      return toast({ title: j.error?.message ?? x.notAllowed, tone: "error" });
    }
    if (j.status === "payment_required" && j.payment)
      return setPending({
        bookingId,
        code: "",
        amountPaise: j.amountPaise ?? 0,
        accessToken: token ?? "",
        payment: j.payment,
      });
    toast({ title: x.done, tone: "success" });
    router.push(ticket);
  };

  if (error || (quote && !quote.allowed))
    return (
      <EmptyState
        art="seats"
        title={x.notAllowed}
        body={error ?? quote?.reason}
        action={
          <Link href={ticket} className="bk-cta w-auto">
            {x.cancel}
          </Link>
        }
      />
    );
  if (!quote)
    return (
      <div className="bk-card-panel grid gap-3" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="bk-bone" />
        ))}
      </div>
    );

  const label =
    quote.diffPaise > 0
      ? fmt(x.pay, { amount: inr(quote.diffPaise) })
      : quote.diffPaise < 0
        ? fmt(x.refund, { amount: inr(-quote.diffPaise) })
        : x.even;
  return (
    <section>
      <div className="bk-paper bk-receipt">
        <h1 className="text-[26px] leading-tight font-[780]">{x.review}</h1>
        <dl className="bk-lines">
          <div className="bk-line">
            <dt>{x.from}</dt>
            <dd className="bk-num">{inr(quote.oldNetPaise)}</dd>
          </div>
          <div className="bk-line">
            <dt>
              {x.to} · <span className="bk-num">{quote.seats.map((s) => s.label).join(", ")}</span>
            </dt>
            <dd className="bk-num">{inr(quote.newTicketsPaise)}</dd>
          </div>
          {quote.feePaise > 0 && (
            <div className="bk-line">
              <dt>{x.fee}</dt>
              <dd className="bk-num">{inr(quote.feePaise)}</dd>
            </div>
          )}
        </dl>
      </div>
      <button
        type="button"
        className="bk-cta mt-6"
        aria-busy={busy || undefined}
        onClick={busy ? undefined : confirm}
      >
        {busy ? (
          <span className="bk-dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        ) : null}
        {label}
      </button>
      <Link href={ticket} className="bk-pill mt-3 w-full justify-center">
        {x.cancel}
      </Link>
      <PaymentSheet
        pending={pending}
        t={t}
        onPaid={() => {
          toast({ title: x.done, tone: "success" });
          router.push(ticket);
        }}
        onFailed={() => {
          setPending(null);
          setBusy(false);
        }}
      />
    </section>
  );
}
