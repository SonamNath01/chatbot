"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Btn, Field, Input } from "./ui";

export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-10 flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        const { error } = await authClient.signIn.email({ email: String(fd.get("email")), password: String(fd.get("password")) });
        if (error) {
          setBusy(false);
          setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "That email and password don't match.");
          return;
        }
        router.replace("/admin");
        router.refresh();
      }}
    >
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus placeholder="you@interval.test" />
      </Field>
      <Field label="Password" htmlFor="password" error={error ?? undefined}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={10} aria-invalid={!!error} />
      </Field>
      <Btn type="submit" variant="primary" disabled={busy} className="mt-2 w-full">
        {busy ? "Checking…" : "Sign in"}
      </Btn>
    </form>
  );
}
