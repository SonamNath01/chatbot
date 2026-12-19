"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startEnrol, submitCode, turnOffTwoStep } from "@/app/admin/two-step/actions";
import { Btn, Field, Input } from "./ui";

type Mode = "verify" | "enrol" | "on" | "off";

const COPY: Record<Mode, { title: string; body: string }> = {
  verify: {
    title: "One more step",
    body: "Open your authenticator app and enter the 6-digit code for Max Cinema.",
  },
  enrol: {
    title: "Set up two-step sign-in",
    body: "Every staff account needs a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password) as well as the password.",
  },
  off: {
    title: "Two-step sign-in is off",
    body: "Add a code from your phone to every sign-in, so a leaked password alone can't open the admin.",
  },
  on: {
    title: "Two-step sign-in is on",
    body: "Each new sign-in asks for a code from your authenticator app.",
  },
};

export function TwoStepForm({
  mode,
  email,
  required,
}: {
  mode: Mode;
  email: string;
  required: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const askCode = mode === "verify" || !!setup || mode === "on";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, then: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.ok) then();
      else setError(r.error ?? "That didn't work. Try again.");
    });

  return (
    <div className="mt-10">
      <h1 className="font-display text-[40px] leading-none">{COPY[mode].title}</h1>
      <p className="text-ink-2 mt-3 text-[15px]">{COPY[mode].body}</p>

      {(mode === "enrol" || mode === "off") && !setup && (
        <Btn
          variant="primary"
          className="mt-8 w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await startEnrol();
              if (r.ok && r.data) setSetup(r.data);
              else if (!r.ok) setError(r.error);
            })
          }
        >
          {pending ? "Preparing…" : "Set up with an app"}
        </Btn>
      )}

      {setup && (
        <div className="mt-8 grid gap-5 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={setup.qr}
            alt="QR code for your authenticator app"
            width={160}
            height={160}
            className="rounded-card bg-[#f4f1ea] p-2"
          />
          <div className="text-[14px]">
            <p className="text-ink-2">Scan the code, or type this key into the app:</p>
            <p
              className="bg-paper-2 mt-2 rounded-xs px-3 py-2 font-mono text-[15px] tracking-[0.06em] break-all select-all"
              data-testid="totp-secret"
            >
              {setup.secret.match(/.{1,4}/g)?.join(" ")}
            </p>
            <p className="text-ink-3 mt-2">Account: {email}</p>
          </div>
        </div>
      )}

      {askCode && (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get("code") ?? "");
            if (mode === "on")
              run(
                () => turnOffTwoStep(code),
                () => router.refresh(),
              );
            else
              run(
                () => submitCode(code),
                () => {
                  router.replace("/admin");
                  router.refresh();
                },
              );
          }}
        >
          <Field
            label={mode === "on" ? "Current code, to turn it off" : "6-digit code"}
            htmlFor="code"
            error={error ?? undefined}
          >
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              aria-invalid={!!error}
              className="font-mono text-[22px] tracking-[0.3em]"
            />
          </Field>
          {(mode !== "on" || !required) && (
            <Btn
              type="submit"
              variant={mode === "on" ? "danger" : "primary"}
              disabled={pending}
              className="w-full"
            >
              {pending ? "Checking…" : mode === "on" ? "Turn off two-step" : "Continue"}
            </Btn>
          )}
        </form>
      )}
      {!askCode && error && (
        <p role="alert" className="text-exit-ink mt-3 text-[14px]">
          {error}
        </p>
      )}

      <div className="text-ink-2 mt-10 flex items-center justify-between text-[13px]">
        {mode === "on" || mode === "off" ? (
          <Link href="/admin" className="hover:text-ink underline underline-offset-4">
            Back to the admin
          </Link>
        ) : (
          <span>Lost your phone? Ask an admin to reset two-step for you.</span>
        )}
        <button
          type="button"
          className="hover:text-ink underline underline-offset-4"
          onClick={async () => {
            const { authClient } = await import("@/lib/auth-client");
            await authClient.signOut();
            router.replace("/admin/sign-in");
          }}
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
