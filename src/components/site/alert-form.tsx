"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { api } from "@/components/account/api";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { subscribeAlert, type FormState } from "./actions";

/** Mobile + explicit consent sign-up for "bookings open" and re-release alerts. An unverified mobile gets a code first. */
export function AlertForm({
  kind,
  filmId,
  consentText,
  locale,
  t,
  onDone,
}: {
  kind: "bookings_open" | "re_release";
  filmId?: string;
  consentText: string;
  locale: Locale;
  t: SiteMessages["more"]["alert"];
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribeAlert, {
    status: "idle",
  });
  const id = useId();
  const done = state.status === "done";
  useEffect(() => {
    if (done) onDone?.();
  }, [done, onDone]);
  const bad = state.fields ?? [];
  const mobileError = bad.includes("mobile") ? t.invalid : null;
  const consentError = bad.includes("consent") ? t.needConsent : null;
  const formRef = useRef<HTMLFormElement>(null);
  const verified = useRef(false);
  const [mobile, setMobile] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [otp, setOtp] = useState<{ phone: string; dev?: string } | null>(null);
  const [code, setCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const needsCode = bad.includes("verify");

  useEffect(() => {
    if (!needsCode || otp || !mobile) return;
    const phone = mobile;
    api<{ devCode?: string }>("/api/booking-otp/send", "POST", { phone }).then((r) =>
      r.ok
        ? setOtp({ phone, dev: r.json.devCode })
        : setOtpError(r.status === 429 ? t.tooMany : t.error),
    );
  }, [needsCode, otp, mobile, t]);

  const confirm = async (e: React.FormEvent<HTMLFormElement>) => {
    if (!otp || verified.current) return;
    e.preventDefault();
    const r = await api("/api/booking-otp/verify", "POST", { phone: otp.phone, code });
    if (!r.ok) return setOtpError(r.status === 429 ? t.tooMany : t.wrongCode);
    verified.current = true;
    setOtpError(null);
    formRef.current?.requestSubmit();
  };

  return (
    <form ref={formRef} action={action} onSubmit={confirm} noValidate className="mt-4 grid gap-4">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="filmId" value={filmId ?? ""} />
      <input type="hidden" name="consentText" value={consentText} />
      <input type="hidden" name="language" value={locale} />
      <Field
        id={`${id}-m`}
        name="mobile"
        label={t.mobile}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={t.placeholder}
        required
        disabled={done}
        error={mobileError}
        hint={done ? undefined : t.mobileHint}
        readOnly={!!otp}
        value={mobile}
        onChange={(e) => setMobile(e.target.value)}
      />
      {otp && !done && (
        <Field
          id={`${id}-o`}
          name="otp"
          label={fmt(t.code, { to: `+91 ${otp.phone.replace(/\D/g, "").slice(-10)}` })}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          error={otpError}
          hint={otp.dev ? fmt(t.devCode, { code: otp.dev }) : t.codeHint}
          autoFocus
        />
      )}
      {!otp && otpError && (
        <p role="alert" className="text-coral text-[14px]">
          {otpError}
        </p>
      )}
      <label className="flex cursor-pointer items-start gap-3 text-[14.5px] leading-snug">
        <input
          type="checkbox"
          name="consent"
          required
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          disabled={done}
          aria-invalid={!!consentError}
          aria-describedby={consentError ? `${id}-c` : undefined}
          className="accent-amber mt-0.5 size-5 shrink-0"
        />
        <span className="text-fg-2">{consentText}</span>
      </label>
      {consentError && (
        <p id={`${id}-c`} role="alert" className="text-coral -mt-2 text-[14px]">
          {consentError}
        </p>
      )}
      <p role="status" className={done ? "text-sage text-[14.5px] font-[560]" : "sr-only"}>
        {done ? (kind === "re_release" ? t.doneClassics : t.done) : ""}
      </p>
      {state.status === "error" && (
        <p role="alert" className="text-coral text-[14px]">
          {t.error}
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        disabled={done}
        state={pending ? "loading" : done ? "success" : "idle"}
        className="justify-self-start"
      >
        {t.submit}
      </Button>
    </form>
  );
}
