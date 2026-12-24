"use client";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { EmptyState } from "@/components/ui";
import { inr, showDate, showTime } from "./format";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";
import { UpiPanel } from "./review-sheet";

interface Share {
  share: {
    id: string;
    label: string | null;
    amountPaise: number;
    status: string;
    orderId: string;
    provider: "razorpay" | "test";
  };
  paidCount: number;
  count: number;
  booking: {
    code: string;
    status: string;
    seats: string[];
    film: string;
    poster: string;
    cinema: string;
    startsAt: string;
    screen: string;
  };
  keyId?: string;
}

/** A friend's page for paying their share of a group booking. */
export function SharePay({
  shareId,
  token,
  locale,
  t,
}: {
  shareId: string;
  token: string;
  locale: Locale;
  t: BookingMessages;
}) {
  const x = t.extra;
  const [data, setData] = useState<Share | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [mode, setMode] = useState<"idle" | "card" | "upi">("idle");
  const url = `/api/payments/shares/${shareId}?t=${encodeURIComponent(token)}`;

  const load = useCallback(
    () =>
      fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j: Share) => {
          setData(j);
          setState("ready");
          return j;
        })
        .catch(() => {
          setState("missing");
          return null;
        }),
    [url],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (state === "loading")
    return <span className="bk-bone mx-auto block h-[420px]! max-w-md rounded-[22px]!" />;
  if (state === "missing" || !data) return <EmptyState art="ticket" title={x.linkInvalid} />;

  const { share, booking: b } = data;
  const pending: PendingPayment = {
    bookingId: "",
    code: b.code,
    amountPaise: share.amountPaise,
    accessToken: token,
    payment: { provider: share.provider, orderId: share.orderId, keyId: data.keyId },
  };
  const done = () => {
    setMode("idle");
    load();
  };
  const message =
    b.status === "paid"
      ? x.groupDone
      : b.status === "expired" || b.status === "failed"
        ? x.groupExpired
        : share.status === "paid"
          ? x.sharePaid
          : null;

  return (
    <section className="bk-share-card">
      <div className="bk-paper">
        <div className="flex gap-4">
          <div className="bk-poster self-start">
            <Image
              src={b.poster}
              alt=""
              fill
              sizes="62px"
              unoptimized={!b.poster.startsWith("https://image.tmdb.org/")}
            />
          </div>
          <div className="min-w-0">
            <p className="text-fg-3 text-[13px] font-[600]">{x.payShareTitle}</p>
            <h1 className="mt-1 text-[26px] leading-tight font-[780]">{b.film}</h1>
            <p className="text-fg-2 mt-1 text-sm">
              {fmt(x.payShareBody, {
                film: b.film,
                cinema: `${b.cinema}, ${b.screen}`,
                date: `${showDate(b.startsAt, locale)} ${showTime(b.startsAt)}`,
                paid: data.paidCount,
                count: data.count,
              })}
            </p>
            <p className="bk-num mt-1 text-sm font-[600]">{b.seats.join(", ")}</p>
          </div>
        </div>
        <p className="bk-gw-amount mt-6!">{inr(share.amountPaise)}</p>
      </div>
      {message ? (
        <p className="bk-applied" role="status">
          {message}
        </p>
      ) : mode === "upi" ? (
        <UpiPanel
          pending={pending}
          t={t}
          onPaid={done}
          onBack={() => setMode("idle")}
          isPaid={async () => (await load())?.share.status === "paid"}
        />
      ) : (
        <div className="mt-6 grid gap-2">
          <button type="button" className="bk-cta" onClick={() => setMode("upi")}>
            {t.checkout.methodUpi}
          </button>
          <button type="button" className="bk-pill justify-center" onClick={() => setMode("card")}>
            {fmt(x.payShare, { amount: inr(share.amountPaise) })}
          </button>
          <p className="bk-note">{t.checkout.methodOnlineBody}</p>
        </div>
      )}
      <PaymentSheet
        pending={mode === "card" ? pending : null}
        t={t}
        onPaid={done}
        onFailed={() => setMode("idle")}
      />
    </section>
  );
}
