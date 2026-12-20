"use client";
import { useEffect, useRef, useState } from "react";
import { inr } from "@/components/booking/format";
import { Button, Sheet, type ButtonState } from "@/components/ui";
import { fmt } from "@/lib/i18n";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";

export interface AccountOrder {
  orderId: string;
  provider: "razorpay" | "test";
  amountPaise: number;
  keyId?: string;
}

type RazorpayCtor = new (o: Record<string, unknown>) => {
  open(): void;
  on(ev: string, cb: () => void): void;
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
  order: AccountOrder | null;
  label: string;
  t: AccountMessages;
  onPaid: () => void;
  onFailed: (dismissed?: boolean) => void;
}

/** Gift card and Max Pass payments: Razorpay Checkout, or the keyless test gateway in development. */
export function AccountPay(p: Props) {
  const latest = useRef(p);
  useEffect(() => {
    latest.current = p;
  });
  const rzp = p.order?.provider === "razorpay" ? p.order : null;

  useEffect(() => {
    if (!rzp) return;
    const { onPaid, onFailed, label } = latest.current;
    let settled = false;
    loadRazorpay()
      .then(() => {
        const R = (window as unknown as { Razorpay: RazorpayCtor }).Razorpay;
        const checkout = new R({
          key: rzp.keyId,
          order_id: rzp.orderId,
          amount: rzp.amountPaise,
          currency: "INR",
          name: "Max Cinema",
          description: label,
          theme: { color: "#F3B65B" },
          handler: async (r: Record<string, string>) => {
            settled = true;
            const v = await api("/api/me/pay", "POST", r);
            if (v.ok) onPaid();
            else onFailed();
          },
          modal: { ondismiss: () => !settled && onFailed(true) },
        });
        checkout.on("payment.failed", () => {
          settled = true;
          api("/api/me/pay", "POST", { orderId: rzp.orderId, failed: true }).finally(() =>
            onFailed(),
          );
        });
        checkout.open();
      })
      .catch(() => onFailed());
  }, [rzp]);

  const test = p.order?.provider === "test" ? p.order : null;
  return (
    <Sheet open={!!test} onClose={() => p.onFailed(true)} title={p.t.pay.title} hideTitle>
      {test && <TestGateway key={test.orderId} {...p} order={test} />}
    </Sheet>
  );
}

function TestGateway({ order, label, t, onPaid, onFailed }: Props & { order: AccountOrder }) {
  const [state, setState] = useState<ButtonState>("idle");
  const [declining, setDeclining] = useState(false);
  const amount = inr(order.amountPaise);

  const complete = async (outcome: "success" | "failure") => {
    if (outcome === "success") setState("loading");
    else setDeclining(true);
    const r = await api("/api/me/pay", "POST", { orderId: order.orderId, outcome });
    if (outcome === "success" && r.ok) {
      setState("success");
      return onPaid();
    }
    setState("idle");
    setDeclining(false);
    onFailed();
  };

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-fg-2 text-[14px] font-[600]">Max Cinema · {t.pay.title}</p>
        <p className="text-fg-3 text-[13px] font-[560]">{label}</p>
      </div>
      <p className="bk-gw-amount mt-6">{amount}</p>
      <p className="text-fg-3 mt-2 truncate text-xs">{order.orderId}</p>
      <p className="text-fg-2 mt-4 text-sm">{t.pay.note}</p>
      <div className="mt-6 flex flex-col gap-2">
        <Button
          variant="accent"
          size="lg"
          className="w-full"
          state={state}
          disabled={declining}
          onClick={state === "idle" ? () => complete("success") : undefined}
        >
          {fmt(t.pay.succeed, { amount })}
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          state={declining ? "loading" : "idle"}
          disabled={state !== "idle"}
          onClick={() => complete("failure")}
        >
          {t.pay.fail}
        </Button>
      </div>
    </div>
  );
}
