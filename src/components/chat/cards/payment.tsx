"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useChatCtx } from "../context";
import { fill, inr } from "../format";
import { Btn } from "./primitives";

type RazorpayCtor = new (o: Record<string, unknown>) => { open(): void; on(ev: string, cb: (r: { error?: { description?: string } }) => void): void };

let scriptPromise: Promise<void> | null = null;
function loadRazorpay() {
  scriptPromise ??= new Promise((res, rej) => {
    if ((window as unknown as { Razorpay?: RazorpayCtor }).Razorpay) return res();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => res();
    s.onerror = () => {
      scriptPromise = null;
      rej(new Error("Razorpay failed to load"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ok: r.ok, json: (await r.json().catch(() => ({}))) as Record<string, unknown> };
};

export function PaymentCard(p: { bookingId: string; amountPaise: number; orderId: string; provider: "razorpay" | "test"; keyId?: string; paymentLinkUrl?: string }) {
  const { t, chat, live } = useChatCtx();
  const [state, setState] = useState<"idle" | "opening" | "sheet" | "working" | "done" | "failed">("idle");

  const report = (status: "success" | "failed", extra: Record<string, unknown> = {}) =>
    chat.send({
      message: status === "success" ? "Payment done" : "Payment failed",
      display: status === "success" ? t.paymentDone : t.paymentFailed,
      action: { type: "payment_result", payload: { bookingId: p.bookingId, orderId: p.orderId, status, ...extra } },
    });

  const payRazorpay = async () => {
    setState("opening");
    try {
      await loadRazorpay();
      const R = (window as unknown as { Razorpay: RazorpayCtor }).Razorpay;
      const rz = new R({
        key: p.keyId,
        order_id: p.orderId,
        amount: p.amountPaise,
        currency: "INR",
        name: "Interval",
        description: "Movie tickets",
        theme: { color: "#111110" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          setState("working");
          const v = await post("/api/payments/verify", r);
          setState(v.ok ? "done" : "failed");
          report(v.ok ? "success" : "failed");
        },
        modal: { ondismiss: () => setState((s) => (s === "opening" ? "idle" : s)) },
      });
      rz.on("payment.failed", async (r) => {
        await post("/api/payments/verify", { failed: true, orderId: p.orderId, reason: r.error?.description ?? "failed" });
        setState("failed");
        report("failed", { reason: r.error?.description });
      });
      rz.open();
    } catch {
      setState("failed");
    }
  };

  const testPay = async (outcome: "success" | "failure") => {
    setState("working");
    const r = await post("/api/payments/test/complete", { orderId: p.orderId, outcome });
    const okPaid = r.ok && r.json.status === "fulfilled";
    setState(okPaid ? "done" : "failed");
    report(okPaid ? "success" : "failed");
  };

  const disabled = !live || chat.busy || state === "working" || state === "done";

  return (
    <div className="border border-ink bg-paper">
      <div className="flex items-baseline justify-between px-4 pt-3.5">
        <p className="micro text-ink-3">{p.provider === "test" ? t.testGateway : "Razorpay"}</p>
        <p className="font-mono text-[18px] tabular">{inr(p.amountPaise)}</p>
      </div>
      <div className="px-4 pt-3 pb-4">
        {state === "done" ? (
          <motion.p initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex h-11 items-center justify-center gap-2 bg-go text-sm font-medium text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
              <motion.path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4 }} />
            </svg>
            {t.paymentDone}
          </motion.p>
        ) : p.paymentLinkUrl && p.provider === "razorpay" && !p.keyId ? (
          <a href={p.paymentLinkUrl} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center bg-exit text-sm font-medium text-white hover:bg-exit-ink">
            {t.paymentLink}
          </a>
        ) : p.provider === "razorpay" ? (
          <Btn variant="accent" className="w-full" disabled={disabled} onClick={payRazorpay}>
            {state === "opening" || state === "working" ? t.paying : fill(t.payNow, { amount: inr(p.amountPaise) })}
          </Btn>
        ) : (
          <>
            <AnimatePresence initial={false} mode="wait">
              {state === "sheet" || state === "working" || state === "failed" ? (
                <motion.div key="sheet" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <p className="mb-3 text-[12.5px] leading-snug text-ink-2">{t.testGatewayNote}</p>
                  <div className="flex gap-2">
                    <Btn variant="accent" className="flex-1" disabled={disabled} onClick={() => testPay("success")}>
                      {state === "working" ? t.paying : t.testSucceed}
                    </Btn>
                    <Btn variant="line" disabled={disabled} onClick={() => testPay("failure")}>
                      {t.testFail}
                    </Btn>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="cta" exit={{ opacity: 0 }}>
                  <Btn variant="accent" className="w-full" disabled={disabled} onClick={() => setState("sheet")}>
                    {fill(t.payNow, { amount: inr(p.amountPaise) })}
                  </Btn>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
        {state === "failed" ? <p className="mt-2 text-[12.5px] text-exit" role="alert">{t.paymentFailed}</p> : null}
      </div>
    </div>
  );
}
