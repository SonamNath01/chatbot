"use client";
import { useState } from "react";
import { inr } from "@/components/booking/format";
import { Button, Chip, Field, toast, type ButtonState } from "@/components/ui";
import { normaliseGiftCode } from "@/lib/account/codes";
import { fmt, type Locale } from "@/lib/i18n";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";
import { AccountPay, type AccountOrder } from "./pay";

const AMOUNTS = [50000, 100000, 200000, 500000];
const MOBILE = /^(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;

export function GiftCard({
  title,
  paise = 100000,
  to,
  from,
  message,
}: {
  title: string;
  paise?: number;
  to?: string;
  from?: string;
  message?: string;
}) {
  return (
    <div className="mx-gift" aria-hidden>
      <p>
        <b>Max Cinema</b> {title}
      </p>
      <strong>{inr(paise)}</strong>
      <p className="mx-gift-note">{message}</p>
      <p>
        <span>{to}</span>
        <span>{from}</span>
      </p>
    </div>
  );
}

export function BuyGiftCard({
  locale,
  t,
  fromName,
}: {
  locale: Locale;
  t: AccountMessages;
  fromName: string | null;
}) {
  const g = t.gift;
  const [amount, setAmount] = useState<number | "custom">(100000);
  const [custom, setCustom] = useState("");
  const [toPhone, setToPhone] = useState("");
  const [toName, setToName] = useState("");
  const [toEmail, setToEmail] = useState("");
  const [from, setFrom] = useState(fromName ?? "");
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<AccountOrder | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const paise = amount === "custom" ? Math.round(Number(custom || 0)) * 100 : amount;
  const amountBad = !(paise >= 25000 && paise <= 1000000);
  const phoneBad = !MOBILE.test(toPhone.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (amountBad || phoneBad) return;
    setState("loading");
    const r = await api<AccountOrder>("/api/me/gift-cards", "POST", {
      amountPaise: paise,
      toPhone,
      toName: toName.trim() || null,
      toEmail: toEmail.trim(),
      fromName: from.trim() || null,
      message: message.trim() || null,
      language: locale,
    });
    if (!r.ok) {
      setState("idle");
      return setError(
        r.status === 429
          ? t.errors.rateLimited
          : r.status === 401
            ? t.errors.signIn
            : t.errors.generic,
      );
    }
    setOrder(r.json);
  };

  if (done)
    return (
      <div className="bk-card-panel" role="status">
        <h2 className="bk-h3">{g.bought}</h2>
        <p className="text-fg-2 mt-2">{fmt(g.boughtBody, { name: done })}</p>
        <Button
          variant="outline"
          className="mt-6"
          onClick={() => {
            setDone(null);
            setToPhone("");
            setToName("");
            setToEmail("");
            setMessage("");
            setTried(false);
          }}
        >
          {g.another}
        </Button>
      </div>
    );

  return (
    <form noValidate onSubmit={submit} className="mx-object">
      <GiftCard
        title={g.title}
        paise={amountBad ? 0 : paise}
        to={toName}
        from={from.trim() && `${g.fromName} ${from.trim()}`}
        message={message}
      />
      <h2 className="bk-h3">{g.buyTitle}</h2>
      <fieldset>
        <legend className="text-fg-2 mb-2 text-[14px] font-[560]">{g.amount}</legend>
        <div className="mx-amounts">
          {AMOUNTS.map((a) => (
            <Chip key={a} selected={amount === a} onClick={() => setAmount(a)}>
              {inr(a)}
            </Chip>
          ))}
          <Chip selected={amount === "custom"} onClick={() => setAmount("custom")}>
            {g.custom}
          </Chip>
        </div>
      </fieldset>
      {amount === "custom" && (
        <Field
          label={g.custom}
          inputMode="numeric"
          value={custom}
          hint={g.customHint}
          error={tried && amountBad ? g.invalidAmount : null}
          onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 5))}
          trailing={<span className="text-fg-3 pr-3">₹</span>}
        />
      )}
      <Field
        label={g.toPhone}
        type="tel"
        inputMode="tel"
        value={toPhone}
        error={tried && phoneBad ? t.signIn.invalidPhone : null}
        onChange={(e) => setToPhone(e.target.value.slice(0, 16))}
      />
      <Field
        label={g.toName}
        value={toName}
        onChange={(e) => setToName(e.target.value.slice(0, 60))}
      />
      <Field
        label={g.toEmail}
        type="email"
        value={toEmail}
        onChange={(e) => setToEmail(e.target.value.slice(0, 200))}
      />
      <Field
        label={g.fromName}
        value={from}
        onChange={(e) => setFrom(e.target.value.slice(0, 60))}
      />
      <label className="flex flex-col gap-2">
        <span className="text-fg-2 text-[14px] font-[560]">{g.message}</span>
        <textarea
          className="bk-textarea py-3"
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 200))}
        />
      </label>
      {error && (
        <p role="alert" className="bk-alert my-0!">
          {error}
        </p>
      )}
      <Button type="submit" variant="accent" size="lg" state={state} className="w-full">
        {fmt(g.pay, { amount: inr(amountBad ? 0 : paise) })}
      </Button>
      <AccountPay
        order={order}
        label={g.title}
        t={t}
        onPaid={() => {
          setOrder(null);
          setState("idle");
          setDone(toName.trim() || toPhone);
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
    </form>
  );
}

export function GiftBalance({ t, initial }: { t: AccountMessages; initial?: string }) {
  const g = t.gift;
  const [code, setCode] = useState(initial ?? "");
  const [state, setState] = useState<ButtonState>("idle");
  const [result, setResult] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normaliseGiftCode(code);
    if (!norm) return setResult({ tone: "err", text: g.invalid });
    setState("loading");
    const r = await api<{ code: string; balancePaise: number }>(
      "/api/me/gift-cards/balance",
      "POST",
      { code: norm },
    );
    setState("idle");
    if (!r.ok)
      return setResult({
        tone: "err",
        text:
          r.status === 404
            ? g.notFound
            : r.status === 429
              ? t.errors.rateLimited
              : t.errors.generic,
      });
    setResult({
      tone: "ok",
      text: fmt(r.json.balancePaise ? g.balance : g.empty, {
        amount: inr(r.json.balancePaise),
        code: r.json.code,
      }),
    });
  };

  return (
    <form noValidate onSubmit={submit} className="bk-card-panel flex flex-col gap-5">
      <h2 className="bk-h3">{g.checkTitle}</h2>
      <Field
        label={g.code}
        value={code}
        placeholder="MAXG-XXXX-XXXX-XXXX"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          setCode(e.target.value.toUpperCase().slice(0, 24));
          setResult(null);
        }}
        style={{ letterSpacing: "0.06em", fontWeight: 620 }}
      />
      {result && (
        <div
          role={result.tone === "err" ? "alert" : "status"}
          className={result.tone === "err" ? "bk-alert my-0!" : "mx-nudge mt-0!"}
        >
          <p className="m-0">{result.text}</p>
          {result.tone === "ok" && (
            <p className="text-fg-2 m-0 mt-1 text-sm font-[500]">{g.spend}</p>
          )}
        </div>
      )}
      <Button type="submit" variant="outline" size="lg" state={state} className="w-full">
        {g.check}
      </Button>
    </form>
  );
}
