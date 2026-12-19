"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { Locale } from "@/lib/i18n";
import type { BookingView } from "@/lib/booking/lookup";
import type { BookingMessages } from "@/messages/booking";
import { Button, cn, EmptyState, Field, Skeleton, type ButtonState } from "@/components/ui";
import { inr, showDate, showTime } from "./format";

const CODE = /^IV[A-Z0-9]{6}$/;
const PHONE_OR_EMAIL = /^(?:(?:\+?91[\s-]?)?\d{5}[\s-]?\d{5}|[^\s@]+@[^\s@]+\.[^\s@]{2,})$/;

export function LookupForm({
  locale,
  t,
  className,
}: {
  locale: Locale;
  t: BookingMessages;
  className?: string;
}) {
  const l = t.lookup;
  const router = useRouter();
  const [code, setCode] = useState("");
  const [contact, setContact] = useState("");
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const codeErr = tried && !CODE.test(code) ? l.codeInvalid : null;
  const contactErr = tried && !PHONE_OR_EMAIL.test(contact.trim()) ? l.contactInvalid : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (!CODE.test(code) || !PHONE_OR_EMAIL.test(contact.trim())) return;
    setState("loading");
    const r = await fetch("/api/bookings/lookup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, contact: contact.trim() }),
    }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as {
      bookingId?: string;
      accessToken?: string;
    } | null;
    if (r?.ok && j?.bookingId && j.accessToken) {
      setState("success");
      return router.push(
        `/${locale}/bookings/${j.bookingId}?t=${encodeURIComponent(j.accessToken)}`,
      );
    }
    setState("idle");
    setError(r?.status === 404 ? l.notFound : r?.status === 429 ? l.rateLimited : l.error);
  };

  return (
    <form noValidate onSubmit={submit} className={cn("flex flex-col gap-6", className)}>
      <Field
        label={l.code}
        placeholder={l.codePlaceholder}
        value={code}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) =>
          setCode(
            e.target.value
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, "")
              .slice(0, 8),
          )
        }
        error={codeErr}
        style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.14em", fontSize: 20 }}
      />
      <Field
        label={l.contact}
        value={contact}
        autoComplete="tel"
        inputMode="email"
        onChange={(e) => setContact(e.target.value.slice(0, 200))}
        error={contactErr}
      />
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="border-exit text-ink-2 border-l-2 pl-3"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <Button
        type="submit"
        variant="accent"
        size="lg"
        state={state}
        className="w-full sm:w-auto sm:self-start"
      >
        {l.submit}
      </Button>
    </form>
  );
}

function SignInForm({ t, onSignedIn }: { t: BookingMessages; onSignedIn: () => void }) {
  const m = t.mine;
  const [contact, setContact] = useState("");
  const [otp, setOtp] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const email = contact.includes("@");
  const phone = `+91${contact.replace(/\D/g, "").slice(-10)}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sentTo && !PHONE_OR_EMAIL.test(contact.trim())) return setError(t.lookup.contactInvalid);
    if (sentTo && !/^\d{6}$/.test(otp)) return setError(m.otpInvalid);
    setState("loading");
    const to = email ? contact.trim().toLowerCase() : phone;
    const r = !sentTo
      ? email
        ? await authClient.emailOtp.sendVerificationOtp({ email: to, type: "sign-in" })
        : await authClient.phoneNumber.sendOtp({ phoneNumber: to })
      : email
        ? await authClient.signIn.emailOtp({ email: to, otp })
        : await authClient.phoneNumber.verify({ phoneNumber: to, code: otp });
    setState("idle");
    if (r.error)
      return setError(
        r.error.status === 429 ? t.lookup.rateLimited : sentTo ? m.otpWrong : t.lookup.error,
      );
    if (!sentTo) return setSentTo(to);
    onSignedIn();
  };

  return (
    <form noValidate onSubmit={submit} className="mt-10 flex max-w-md flex-col gap-5">
      <p className="micro text-ink-3">{m.signIn}</p>
      {sentTo ? (
        <Field
          label={m.otp.replace("{to}", sentTo)}
          value={otp}
          inputMode="numeric"
          autoComplete="one-time-code"
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.3em", fontSize: 20 }}
        />
      ) : (
        <Field
          label={m.signInContact}
          value={contact}
          autoComplete="tel"
          inputMode="email"
          onChange={(e) => setContact(e.target.value.slice(0, 200))}
        />
      )}
      {error && (
        <p role="alert" className="border-exit text-ink-2 border-l-2 pl-3">
          {error}
        </p>
      )}
      <Button type="submit" state={state} className="w-full sm:w-auto sm:self-start">
        {sentTo ? m.verify : m.sendCode}
      </Button>
    </form>
  );
}

export function LookupPage({ locale, t }: { locale: Locale; t: BookingMessages }) {
  const l = t.lookup;
  return (
    <main
      id="main"
      className="mx-auto grid max-w-[1200px] gap-12 px-5 py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)] md:gap-20 md:px-16 md:py-24"
    >
      <div>
        <p className="micro text-exit">{l.eyebrow}</p>
        <h1 className="font-display text-display-l mt-5">{l.title}</h1>
        <p className="text-body-l text-ink-2 mt-5 max-w-md">{l.body}</p>
        <div aria-hidden className="mt-10 hidden max-w-sm md:flex">
          <div className="border-rule-strong flex-1 border p-5">
            <span className="bg-rule block h-2 w-16" />
            <span className="bg-paper-3 mt-4 block h-5 w-40" />
            <span className="bg-rule mt-3 block h-2 w-28" />
          </div>
          <div className="border-rule-strong flex w-36 flex-col items-center justify-center gap-2 border border-l-0 border-dashed p-4">
            <span className="micro text-ink-3">{t.ticket.stub.booking}</span>
            <span className="relative font-mono text-sm font-semibold tracking-[0.12em]">
              IV7K3QPA
              <svg
                viewBox="0 0 100 30"
                preserveAspectRatio="none"
                className="text-exit absolute -inset-x-2.5 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+1.25rem)]"
              >
                <path
                  d="M6 16C4 6 40 2 70 3s30 10 24 16-40 9-66 8S2 24 8 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </span>
          </div>
        </div>
      </div>
      <LookupForm locale={locale} t={t} className="md:pt-16" />
    </main>
  );
}

export function MyBookings({ locale, t }: { locale: Locale; t: BookingMessages }) {
  const m = t.mine;
  const [state, setState] = useState<"loading" | "ready" | "guest" | "error">("loading");
  const [list, setList] = useState<{ upcoming: BookingView[]; past: BookingView[] }>({
    upcoming: [],
    past: [],
  });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    authClient
      .getSession()
      .then(async ({ data }) => {
        if (!alive) return;
        if (!data) return setState("guest");
        const r = await fetch("/api/bookings/mine", { cache: "no-store" });
        if (!alive) return;
        if (r.status === 401) return setState("guest");
        if (!r.ok) return setState("error");
        const all = ((await r.json()) as { bookings: BookingView[] }).bookings;
        const now = Date.now();
        setList({
          upcoming: all.filter((b) => new Date(b.show.endsAt).getTime() > now),
          past: all.filter((b) => new Date(b.show.endsAt).getTime() <= now),
        });
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [reload]);

  if (state === "guest")
    return (
      <main
        id="main"
        className="mx-auto grid max-w-[1200px] gap-12 px-5 py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)] md:gap-20 md:px-16 md:py-24"
      >
        <div>
          <p className="micro text-exit">{m.eyebrow}</p>
          <h1 className="font-display text-display-l mt-5">{m.signedOut}</h1>
          <p className="text-body-l text-ink-2 mt-5 max-w-md">{m.signedOutBody}</p>
          <SignInForm t={t} onSignedIn={() => setReload((n) => n + 1)} />
        </div>
        <LookupForm locale={locale} t={t} className="md:pt-16" />
      </main>
    );

  const { upcoming, past } = list;

  return (
    <main id="main" className="mx-auto max-w-[1200px] px-5 py-14 md:px-16 md:py-24">
      <p className="micro text-exit">{m.eyebrow}</p>
      <h1 className="font-display text-display-l mt-5">{m.title}</h1>
      {state === "loading" && (
        <ul aria-busy="true" className="mt-12 flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </ul>
      )}
      {state === "error" && (
        <EmptyState
          art="reel"
          title={m.error}
          action={
            <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
              {m.retry}
            </Button>
          }
        />
      )}
      {state === "ready" && !upcoming.length && !past.length && (
        <EmptyState
          art="ticket"
          title={m.empty}
          body={m.emptyBody}
          action={
            <Link
              href={`/${locale}/movies`}
              className="bg-ink text-paper hover:bg-ink-2 inline-flex h-11 items-center rounded-xs px-5 font-medium"
            >
              {m.browse}
            </Link>
          }
        />
      )}
      {[
        [m.upcoming, upcoming],
        [m.past, past],
      ].map(([label, group]) =>
        (group as BookingView[]).length ? (
          <section key={label as string} className="mt-14">
            <h2 className="micro text-ink-3">{label as string}</h2>
            <ul className="border-rule mt-4 border-t">
              {(group as BookingView[]).map((b, i) => (
                <motion.li
                  key={b.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 8) * 0.04 }}
                >
                  <Link
                    href={`/${locale}/bookings/${b.id}`}
                    className="group border-rule hover:bg-paper-2 grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b py-5 transition-colors md:grid-cols-[11.5rem_1fr_auto_auto] md:px-3"
                  >
                    <span className="text-ink-2 tabular font-mono text-sm md:order-none">
                      {showDate(b.show.startsAt, locale)} · {showTime(b.show.startsAt)}
                    </span>
                    <span
                      className={cn(
                        "micro justify-self-end md:order-last",
                        b.status === "paid" ? "text-go" : "text-ink-3",
                      )}
                    >
                      {m.status[b.status] ?? b.status}
                    </span>
                    <span className="font-display col-span-2 text-[1.75rem] leading-tight md:col-span-1">
                      <span
                        className={cn(
                          b.status !== "paid" &&
                            b.status !== "checked_in" &&
                            "text-ink-3 line-through decoration-1",
                        )}
                      >
                        {b.film.title}
                      </span>
                      <span className="text-ink-3 mt-1 block font-sans text-sm">
                        {b.cinema.name}
                      </span>
                    </span>
                    <span className="text-ink-2 tabular font-mono text-sm">
                      {b.seats.map((s) => s.label).join(" ")} · {inr(b.totalPaise)}
                    </span>
                  </Link>
                </motion.li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
      <Link
        href={`/${locale}/bookings/lookup`}
        className="text-ink-3 hover:text-ink hover:decoration-exit mt-16 inline-block text-sm underline decoration-1 underline-offset-4"
      >
        {m.signedOut}
      </Link>
    </main>
  );
}
