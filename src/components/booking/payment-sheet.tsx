"use client";
import { useEffect, useRef, useState } from "react";
import { fmt } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { Button, Sheet, toast, type ButtonState } from "@/components/ui";
import { inr } from "./format";

export interface PendingPayment {
  bookingId: string;
  code: string;
  amountPaise: number;
  accessToken: string;
  payment: { provider: "razorpay" | "test" | "counter"; orderId: string; keyId?: string };
}
type Paid = {
  status?: string;
  bookingId?: string;
  accessToken?: string;
  error?: { message?: string };
};
type RazorpayCtor = new (o: Record<string, unknown>) => {
  open(): void;
  on(ev: string, cb: (r: { error?: { description?: string } }) => void): void;
};

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: r.ok, json: (await r.json().catch(() => ({}))) as Paid };
};

let script: Promise<void> | null = null;
const loadRazorpay = () =>
  (script ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      script = null;
      reject(new Error("Razorpay failed to load"));
    };
    document.head.appendChild(s);
  }));

interface Props {
  pending: PendingPayment | null;
  t: BookingMessages;
  onPaid: (bookingId: string, token: string) => void;
  onFailed: (dismissed?: boolean) => void;
}

/** Razorpay Checkout when the server issued a Razorpay order, otherwise the built-in test gateway sheet. */
export function PaymentSheet(p: Props) {
  const rzp = p.pending?.payment.provider === "razorpay" ? p.pending : null;
  const latest = useRef(p);
  useEffect(() => {
    latest.current = p;
  });

  useEffect(() => {
    if (!rzp) return;
    const { onPaid, onFailed, t } = latest.current;
    let settled = false;
    loadRazorpay()
      .then(() => {
        const R = (window as unknown as { Razorpay: RazorpayCtor }).Razorpay;
        const checkout = new R({
          key: rzp.payment.keyId,
          order_id: rzp.payment.orderId,
          amount: rzp.amountPaise,
          currency: "INR",
          name: "Max Cinema",
          description: rzp.code,
          theme: { color: "#F3B65B" },
          handler: async (r: Record<string, string>) => {
            settled = true;
            const v = await post("/api/payments/verify", r);
            if (v.ok && v.json.status !== "failed") {
              if (v.json.status === "seat_lost")
                toast({ title: t.checkout.seatLost, tone: "warning", duration: 8000 });
              onPaid(v.json.bookingId ?? rzp.bookingId, v.json.accessToken ?? rzp.accessToken);
            } else onFailed();
          },
          modal: { ondismiss: () => !settled && onFailed(true) },
        });
        checkout.on("payment.failed", (r) => {
          settled = true;
          post("/api/payments/verify", {
            failed: true,
            orderId: rzp.payment.orderId,
            reason: r.error?.description ?? "failed",
          }).finally(() => onFailed());
        });
        checkout.open();
      })
      .catch(() => onFailed());
  }, [rzp]);

  const test = p.pending?.payment.provider === "test" ? p.pending : null;
  return (
    <Sheet open={!!test} onClose={() => p.onFailed(true)} title={p.t.checkout.testTitle} hideTitle>
      {test && <TestGateway key={test.payment.orderId} {...p} pending={test} />}
    </Sheet>
  );
}

function TestGateway({ pending, t, onPaid, onFailed }: Props & { pending: PendingPayment }) {
  const c = t.checkout;
  const [state, setState] = useState<ButtonState>("idle");
  const [declining, setDeclining] = useState(false);
  const amount = inr(pending.amountPaise);

  const complete = async (outcome: "success" | "failure") => {
    if (outcome === "success") setState("loading");
    else setDeclining(true);
    const r = await post("/api/payments/test/complete", {
      orderId: pending.payment.orderId,
      outcome,
    }).catch(() => null);
    if (outcome === "success" && r?.ok) {
      setState("success");
      if (r.json.status === "seat_lost")
        toast({ title: c.seatLost, tone: "warning", duration: 8000 });
      return onPaid(
        r.json.bookingId ?? pending.bookingId,
        r.json.accessToken ?? pending.accessToken,
      );
    }
    setState("idle");
    setDeclining(false);
    onFailed();
  };

  return (
    <div className="bk-gw">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-fg-2 text-[14px] font-[600]">Max Cinema · {c.testTitle}</p>
        <p className="text-fg-3 text-[13px] font-[560]">{pending.code}</p>
      </div>
      <p className="text-fg-3 mt-6 text-[14px] font-[560]">{c.testAmount}</p>
      <p className="bk-gw-amount">{amount}</p>

      <div aria-hidden className="bk-card">
        <div className="flex items-center justify-between">
          <span className="text-fg-2 text-[13px] font-[600]">{c.testCard}</span>
          <svg viewBox="0 0 32 24" className="h-6 w-8">
            <rect
              x="1"
              y="1"
              width="30"
              height="22"
              rx="5"
              fill="var(--color-amber)"
              opacity=".85"
            />
            <path
              d="M1 9h9m12 0h9M1 15h9m12 0h9M10 1v22m12-22v22"
              stroke="#1d1407"
              strokeOpacity=".35"
              fill="none"
            />
          </svg>
        </div>
        <p className="mt-7 text-[19px] font-[620] tracking-[0.14em]">4111 1111 1111 1111</p>
        <div className="text-fg-3 mt-2 flex justify-between text-[13px] font-[560]">
          <span>12 / 34</span>
          <span>CVV 123</span>
        </div>
      </div>

      <dl className="bk-line mt-5 border-t border-[var(--line)] pt-4 text-sm">
        <dt className="text-fg-3">{c.testOrder}</dt>
        <dd className="text-fg-2 truncate text-xs">{pending.payment.orderId}</dd>
      </dl>
      <p className="text-fg-2 mt-3 text-sm">{c.testNote}</p>

      <div className="mt-6 flex flex-col gap-2">
        <button
          type="button"
          className="bk-cta"
          disabled={declining}
          aria-busy={state === "loading" || undefined}
          onClick={state === "idle" ? () => complete("success") : undefined}
        >
          {state === "loading" ? (
            <span className="bk-dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          ) : state === "success" ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden
            >
              <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          {fmt(c.testSucceed, { amount })}
        </button>
        <Button
          variant="ghost"
          className="w-full"
          state={declining ? "loading" : "idle"}
          disabled={state !== "idle"}
          onClick={() => complete("failure")}
        >
          {c.testFail}
        </Button>
      </div>
    </div>
  );
}
