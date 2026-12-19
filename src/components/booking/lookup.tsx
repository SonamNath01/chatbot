"use client";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { Locale } from "@/lib/i18n";
import type { BookingView } from "@/lib/booking/lookup";
import type { BookingMessages } from "@/messages/booking";
import { Button, cn, EmptyState, Field, type ButtonState } from "@/components/ui";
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
        style={{ letterSpacing: "0.1em", fontSize: 20, fontWeight: 650 }}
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
            className="bk-alert my-0!"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <Button type="submit" size="lg" state={state} className="w-full sm:w-auto sm:self-start">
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
    <form noValidate onSubmit={submit} className="bk-card-panel mt-10 flex max-w-md flex-col gap-5">
      <h2 className="bk-h3">{m.signIn}</h2>
      {sentTo ? (
        <Field
          label={m.otp.replace("{to}", sentTo)}
          value={otp}
          inputMode="numeric"
          autoComplete="one-time-code"
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          style={{ letterSpacing: "0.3em", fontSize: 20, fontWeight: 650 }}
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
        <p role="alert" className="bk-alert my-0!">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="ghost"
        state={state}
        className="w-full sm:w-auto sm:self-start"
      >
        {sentTo ? m.verify : m.sendCode}
      </Button>
    </form>
  );
}

export function LookupPage({ locale, t }: { locale: Locale; t: BookingMessages }) {
  const l = t.lookup;
  return (
    <div className="bk-page">
      <main id="main" className="bk-wrap bk-split">
        <div>
          <p className="bk-kicker">{l.eyebrow}</p>
          <h1 className="bk-display">{l.title}</h1>
          <p className="bk-lede">{l.body}</p>
          <div aria-hidden className="bk-mini-tk">
            <div>
              <i className="w-14" />
              <i className="mt-4 h-5! w-40" />
              <i className="mt-3 w-28" />
            </div>
            <div>
              <small>{t.ticket.stub.booking}</small>
              <b>IV7K3QPA</b>
            </div>
          </div>
        </div>
        <LookupForm locale={locale} t={t} className="bk-card-panel self-start" />
      </main>
    </div>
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
      <div className="bk-page">
        <main id="main" className="bk-wrap bk-split">
          <div>
            <p className="bk-kicker">{m.eyebrow}</p>
            <h1 className="bk-display">{m.signedOut}</h1>
            <p className="bk-lede">{m.signedOutBody}</p>
            <SignInForm t={t} onSignedIn={() => setReload((n) => n + 1)} />
          </div>
          <LookupForm locale={locale} t={t} className="bk-card-panel self-start md:mt-16" />
        </main>
      </div>
    );

  const { upcoming, past } = list;

  return (
    <div className="bk-page">
      <main id="main" className="bk-wrap">
        <p className="bk-kicker">{m.eyebrow}</p>
        <h1 className="bk-display">{m.title}</h1>
        {state === "loading" && (
          <ul aria-busy="true" className="mt-12 flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <span key={i} className="bk-bone h-24! rounded-[18px]!" />
            ))}
          </ul>
        )}
        {state === "error" && (
          <EmptyState
            art="reel"
            title={m.error}
            action={
              <button type="button" className="bk-pill" onClick={() => setReload((n) => n + 1)}>
                {m.retry}
              </button>
            }
          />
        )}
        {state === "ready" && !upcoming.length && !past.length && (
          <EmptyState
            art="ticket"
            title={m.empty}
            body={m.emptyBody}
            action={
              <Link href={`/${locale}/movies`} className="bk-cta w-auto">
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
            <section key={label as string} className="mt-12">
              <h2 className="bk-h3">{label as string}</h2>
              <ul className="bk-list">
                {(group as BookingView[]).map((b, i) => {
                  const ok = b.status === "paid" || b.status === "checked_in";
                  return (
                    <motion.li
                      key={b.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 8) * 0.04 }}
                    >
                      <Link href={`/${locale}/bookings/${b.id}`} data-off={!ok || undefined}>
                        <span className="bk-list-art">
                          <Image
                            src={b.film.posterUrl}
                            alt=""
                            fill
                            sizes="56px"
                            unoptimized={!b.film.posterUrl.startsWith("https://image.tmdb.org/")}
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b>{b.film.title}</b>
                          <small>
                            {showDate(b.show.startsAt, locale)} · {showTime(b.show.startsAt)} ·{" "}
                            {b.cinema.name}
                          </small>
                          <small>
                            {b.seats.map((s) => s.label).join(" ")} · {inr(b.totalPaise)}
                          </small>
                        </span>
                        <span className={cn("bk-status", ok && "bk-status-ok")}>
                          {m.status[b.status] ?? b.status}
                        </span>
                      </Link>
                    </motion.li>
                  );
                })}
              </ul>
            </section>
          ) : null,
        )}
        <Link href={`/${locale}/bookings/lookup`} className="bk-pill mt-14">
          {m.signedOut}
        </Link>
      </main>
    </div>
  );
}
