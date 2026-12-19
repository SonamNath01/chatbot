"use client";
import { useState } from "react";
import { Button, type ButtonState } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import type { CareMessages } from "@/messages/care";
import { fill } from "./ui";

/** Mobile OTP sign-in (Better Auth), so privacy pages only ever show a verified number's data. */
export function PhoneSignIn({
  t,
  onSignedIn,
}: {
  t: CareMessages["signIn"];
  onSignedIn: () => void;
}) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!sentTo && !/^[6-9]\d{9}$/.test(digits)) return setError(t.invalid);
    if (sentTo && !/^\d{6}$/.test(code)) return setError(t.wrong);
    setState("loading");
    const to = sentTo ?? `+91${digits}`;
    const r = sentTo
      ? await authClient.phoneNumber.verify({ phoneNumber: to, code })
      : await authClient.phoneNumber.sendOtp({ phoneNumber: to });
    setState("idle");
    if (r.error) return setError(sentTo ? t.wrong : t.error);
    if (!sentTo) return setSentTo(to);
    onSignedIn();
  };

  return (
    <form noValidate onSubmit={submit} className="flex max-w-md flex-col gap-4">
      {sentTo ? (
        <Field
          label={fill(t.code, { phone: `${sentTo.slice(0, 3)} ••••• ${sentTo.slice(-3)}` })}
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          error={error}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          style={{ letterSpacing: "0.3em", fontSize: 20, fontWeight: 650 }}
        />
      ) : (
        <Field
          label={t.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          error={error}
          maxLength={16}
          onChange={(e) => setPhone(e.target.value)}
        />
      )}
      <Button type="submit" variant="primary" state={state} className="self-start">
        {sentTo ? t.verify : t.send}
      </Button>
    </form>
  );
}
