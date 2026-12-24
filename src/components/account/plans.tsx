"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inr } from "@/components/booking/format";
import { Button, Dialog, Field, toast, type ButtonState } from "@/components/ui";
import { fmt } from "@/lib/i18n";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";
import { AccountPay, type AccountOrder } from "./pay";

export function PassActions({
  t,
  pricePaise,
  live,
  cancelled,
  until,
}: {
  t: AccountMessages;
  pricePaise: number;
  live: boolean;
  cancelled: boolean;
  until: string | null;
}) {
  const p = t.pass;
  const router = useRouter();
  const [state, setState] = useState<ButtonState>("idle");
  const [order, setOrder] = useState<AccountOrder | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [stopping, setStopping] = useState<ButtonState>("idle");
  const amount = inr(pricePaise);

  const start = async () => {
    setState("loading");
    const r = await api<AccountOrder>("/api/me/pass", "POST");
    if (!r.ok) {
      setState("idle");
      return toast({
        title: r.status === 429 ? t.errors.rateLimited : t.errors.generic,
        tone: "error",
      });
    }
    setOrder(r.json);
  };

  const stop = async () => {
    setStopping("loading");
    const r = await api("/api/me/pass", "DELETE");
    setStopping("idle");
    setConfirm(false);
    if (!r.ok) return toast({ title: t.errors.generic, tone: "error" });
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="accent" size="lg" state={state} onClick={start}>
        {fmt(live ? p.renew : p.start, { amount })}
      </Button>
      {live && !cancelled && (
        <Button variant="ghost" size="lg" onClick={() => setConfirm(true)}>
          {p.cancel}
        </Button>
      )}
      <AccountPay
        order={order}
        label={p.title}
        t={t}
        onPaid={() => {
          setOrder(null);
          setState("success");
          toast({ title: p.joined, tone: "success" });
          router.refresh();
          setTimeout(() => setState("idle"), 1200);
        }}
        onFailed={(dismissed) => {
          setOrder(null);
          setState("idle");
          toast({
            title: dismissed ? t.pay.dismissed : t.pay.failed,
            tone: dismissed ? "neutral" : "error",
          });
        }}
      />
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={p.cancelConfirm}
        description={until ? fmt(p.cancelBody, { date: until }) : undefined}
      >
        <div className="flex flex-col gap-2">
          <Button variant="accent" size="lg" state={stopping} onClick={stop} className="w-full">
            {p.cancel}
          </Button>
          <Button variant="ghost" onClick={() => setConfirm(false)} className="w-full">
            {p.keep}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export function ReferActions({
  t,
  code,
  rewardPaise,
  shareUrl,
  initial,
  canClaim,
}: {
  t: AccountMessages;
  code: string;
  rewardPaise: number;
  shareUrl: string;
  initial?: string;
  canClaim: boolean;
}) {
  const r = t.refer;
  const amount = inr(rewardPaise);
  const [friend, setFriend] = useState(initial ?? "");
  const [state, setState] = useState<ButtonState>("idle");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const text = fmt(r.shareText, { code, amount, url: shareUrl });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast({ title: r.copied, tone: "success" });
    } catch {
      toast({ title: t.errors.generic, tone: "error" });
    }
  };

  const claim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (friend.trim().length < 4) return;
    setState("loading");
    setMsg(null);
    const res = await api("/api/me/refer", "POST", { code: friend.trim().toUpperCase() });
    if (res.ok) {
      setState("success");
      return setMsg({ tone: "ok", text: fmt(r.linked, { amount }) });
    }
    setState("idle");
    setMsg({
      tone: "err",
      text:
        r.errors[res.json.error?.code ?? ""] ??
        (res.status === 429 ? t.errors.rateLimited : t.errors.generic),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="mx-refer">
          <div>
            <p>{r.yourCode}</p>
            <p className="mx-code">{code}</p>
          </div>
          <div>
            <p className="mx-code">{amount}</p>
            <p>{r.each}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="accent" onClick={copy}>
            {r.copy}
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener"
            className="bk-pill h-12!"
          >
            {r.share}
          </a>
        </div>
      </div>
      {canClaim && (
        <form noValidate onSubmit={claim} className="bk-card-panel flex flex-col gap-4">
          <h2 className="bk-h3">{r.have}</h2>
          <Field
            label={r.friendCode}
            value={friend}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setFriend(e.target.value.toUpperCase().slice(0, 16));
              setMsg(null);
            }}
          />
          {msg && (
            <p
              role={msg.tone === "err" ? "alert" : "status"}
              className={msg.tone === "err" ? "bk-alert my-0!" : "mx-nudge mt-0!"}
            >
              {msg.text}
            </p>
          )}
          <Button
            type="submit"
            variant="outline"
            state={state}
            disabled={state === "success"}
            className="w-full"
          >
            {r.apply}
          </Button>
        </form>
      )}
    </div>
  );
}
