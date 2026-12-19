"use client";
import { useEffect, useRef, useState } from "react";
import { fmt } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { Button, Sheet, toast, type ButtonState } from "@/components/ui";
import { inr, PAPER_VARS } from "./format";

export interface PendingPayment {
  bookingId: string;
  code: string;
  amountPaise: number;
  accessToken: string;
  payment: { provider: "razorpay" | "test"; orderId: string; keyId?: string };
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
          name: "Interval",
          description: rzp.code,
          theme: { color: "#C8231B" },
          handler: async (r: Record<string, string>) => {
            settled = true;
            const v = await post("/api/payments/verify", r);
            if (v.ok && v.json.bookingId) {
              if (v.json.status === "seat_lost")
                toast({ title: t.checkout.seatLost, tone: "warning", duration: 8000 });
              onPaid(v.json.bookingId, v.json.accessToken ?? rzp.accessToken);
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
    if (outcome === "success" && r?.ok && r.json.bookingId) {
      setState("success");
      if (r.json.status === "seat_lost")
        toast({ title: c.seatLost, tone: "warning", duration: 8000 });
      return onPaid(r.json.bookingId, r.json.accessToken ?? pending.accessToken);
    }
    setState("idle");
    setDeclining(false);
    onFailed();
  };

  return (
    <div style={PAPER_VARS} className="md:pt-3">
      <div className="flex items-baseline justify-between gap-4">
        <p className="micro text-exit">Interval · {c.testTitle}</p>
        <p className="micro text-ink-3 tabular">{pending.code}</p>
      </div>
      <p className="micro text-ink-3 mt-6">{c.testAmount}</p>
      <p className="tabular mt-1 font-mono text-[2.75rem] leading-none font-medium tracking-tight">
        {amount}
      </p>

      <div aria-hidden className="border-rule-strong text-ink-2 mt-6 border p-4 font-mono">
        <div className="flex items-center justify-between">
          <span className="micro text-ink-3">{c.testCard}</span>
          <svg viewBox="0 0 28 20" className="text-ink-3 h-5 w-7">
            <rect x="0.5" y="0.5" width="27" height="19" fill="none" stroke="currentColor" />
            <path
              d="M0.5 7h8M0.5 13h8M19.5 7h8M19.5 13h8M8.5 0.5v19M19.5 0.5v19"
              fill="none"
              stroke="currentColor"
            />
          </svg>
        </div>
        <p className="tabular mt-5 text-lg tracking-[0.16em]">4111 1111 1111 1111</p>
        <div className="micro text-ink-3 mt-2 flex justify-between">
          <span>12 / 34</span>
          <span>CVV 123</span>
        </div>
      </div>

      <dl className="border-rule mt-5 flex justify-between gap-4 border-t pt-4 text-sm">
        <dt className="text-ink-3">{c.testOrder}</dt>
        <dd className="text-ink-2 truncate font-mono text-xs">{pending.payment.orderId}</dd>
      </dl>
      <p className="text-ink-2 mt-4 text-sm">{c.testNote}</p>

      <div className="mt-6 flex flex-col gap-2">
        <Button
          variant="accent"
          size="lg"
          className="w-full"
          state={state}
          disabled={declining}
          onClick={() => complete("success")}
        >
          {fmt(c.testSucceed, { amount })}
        </Button>
        <Button
          variant="outline"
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
