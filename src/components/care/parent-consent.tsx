"use client";
import { useState } from "react";
import { Button, type ButtonState } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { CareMessages } from "@/messages/care";
import { fill, postJson } from "./ui";

/** Under-18s: a code goes to a parent or guardian's mobile, and they enter it here to agree. */
export function ParentConsent({
  t,
  onVerified,
}: {
  t: CareMessages["consent"];
  onVerified: (id: string) => void;
}) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<{ id: string; phone: string; devCode?: string } | null>(null);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sent) {
      if (!/^[6-9]\d{9}$/.test(phone.replace(/\D/g, "").slice(-10))) return setError(t.parentPhone);
      setState("loading");
      const r = await postJson<{ id: string; phone: string; devCode?: string }>(
        "/api/consent/parent",
        { action: "send", phone },
      );
      setState("idle");
      if (!r.ok) return setError(t.expiredCode);
      return setSent(r.data);
    }
    if (!/^\d{6}$/.test(code)) return setError(t.wrongCode);
    setState("loading");
    const r = await postJson("/api/consent/parent", { action: "verify", id: sent.id, code });
    setState("idle");
    if (!r.ok) return setError(r.status === 410 ? t.expiredCode : t.wrongCode);
    onVerified(sent.id);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <p className="text-[16px] font-[650]">{t.parentTitle}</p>
        <p className="text-fg-2 mt-1 text-[14.5px]">{t.parentBody}</p>
      </div>
      {sent ? (
        <Field
          label={fill(t.code, { phone: sent.phone })}
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          error={error}
          hint={sent.devCode ? fill(t.devCode, { code: sent.devCode }) : undefined}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          style={{ letterSpacing: "0.3em", fontSize: 20, fontWeight: 650 }}
        />
      ) : (
        <Field
          label={t.parentPhone}
          type="tel"
          inputMode="tel"
          value={phone}
          error={error}
          maxLength={16}
          onChange={(e) => setPhone(e.target.value)}
        />
      )}
      <Button type="submit" size="sm" state={state} className="self-start">
        {sent ? t.verify : t.sendCode}
      </Button>
    </form>
  );
}
