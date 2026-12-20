"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Field, type ButtonState } from "@/components/ui";
import { fmt } from "@/lib/i18n";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";

const MOBILE = /^(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;

/** Mobile number and the booking OTP: proves this browser holds the number. */
export function SignIn({ t, title }: { t: AccountMessages; title?: string }) {
  const s = t.signIn;
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<{ to: string; dev?: string } | null>(null);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const to = `+91 ${phone.replace(/\D/g, "").slice(-10)}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sent && !MOBILE.test(phone.trim())) return setError(s.invalidPhone);
    if (sent && !/^\d{6}$/.test(code)) return codeRef.current?.focus();
    setState("loading");
    const r = sent
      ? await api("/api/booking-otp/verify", "POST", { phone, code })
      : await api<{ devCode?: string }>("/api/booking-otp/send", "POST", { phone });
    if (!r.ok) {
      setState("idle");
      const c = r.json.error?.code;
      return setError(
        r.status === 429
          ? s.tooMany
          : c === "OTP_EXPIRED"
            ? s.expired
            : c === "OTP_WRONG"
              ? s.wrongCode
              : r.status === 422
                ? s.invalidPhone
                : t.errors.generic,
      );
    }
    if (!sent) {
      setState("idle");
      setSent({ to, dev: (r.json as { devCode?: string }).devCode });
      return setTimeout(() => codeRef.current?.focus(), 50);
    }
    setState("success");
    router.refresh();
  };

  return (
    <form noValidate onSubmit={submit} className="bk-card-panel flex flex-col gap-5">
      {title && <h2 className="bk-h3">{title}</h2>}
      {sent ? (
        <Field
          ref={codeRef}
          label={fmt(s.code, { to: sent.to })}
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          hint={sent.dev ? fmt(s.devCode, { code: sent.dev }) : undefined}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          style={{ letterSpacing: "0.3em", fontSize: 20, fontWeight: 650 }}
        />
      ) : (
        <Field
          label={s.phone}
          value={phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="98765 43210"
          onChange={(e) => setPhone(e.target.value.slice(0, 16))}
        />
      )}
      {error && (
        <p role="alert" className="bk-alert my-0!">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="accent" size="lg" state={state}>
          {sent ? s.verify : s.send}
        </Button>
        {sent && (
          <Button
            type="button"
            variant="link"
            onClick={() => {
              setSent(null);
              setCode("");
              setError(null);
            }}
          >
            {s.change}
          </Button>
        )}
      </div>
    </form>
  );
}
