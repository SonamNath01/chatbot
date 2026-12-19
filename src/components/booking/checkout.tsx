"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import { stagger } from "@/lib/motion";
import type { PriceBreakdown } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import {
  Button,
  cn,
  EmptyState,
  Field,
  Odometer,
  ReelTimer,
  Skeleton,
  Stepper,
  toast,
  useStillCut,
  type ButtonState,
} from "@/components/ui";
import { inr, mmss, PAPER_VARS, showDate, showTime, type ShowInfo } from "./format";
import { raiseHouseLights } from "./house-lights";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";
import { Perforation } from "./perforation";
import { ShowHeading } from "./seat-picker";

export interface FnbItem {
  id: string;
  name: string;
  description: string;
  pricePaise: number;
  isCombo: boolean;
  veg: boolean;
}
export interface OfferChip {
  code: string;
  title: string;
}
interface Quote {
  breakdown: PriceBreakdown;
  holdExpiresAt: string;
  offerError: { code: string; message: string } | null;
}
type ApiError = { error?: { code?: string; message?: string } };

const post = async <T,>(url: string, body: unknown) => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await r.json().catch(() => ({}))) as T & ApiError;
  return { ok: r.ok, status: r.status, json };
};

const PHONE = /^(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EXPIRED = new Set(["NO_SEATS_HELD", "HOLD_EXPIRED"]);

function Section({
  n,
  title,
  body,
  children,
}: {
  n: string;
  title: string;
  body?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-[var(--line)] pt-8 pb-12">
      <div className="flex items-baseline gap-4">
        <span className="micro text-exit tabular">{n}</span>
        <h2 className="font-display text-title">{title}</h2>
      </div>
      {body && <p className="mt-2 max-w-xl pl-9 text-[var(--fg-3)]">{body}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

const Selected = ({ on }: { on: boolean }) => (
  <span
    aria-hidden
    className={cn(
      "bg-exit absolute inset-y-0 left-0 w-0.5 origin-top transition-transform duration-300",
      on ? "scale-y-100" : "scale-y-0",
    )}
  />
);

const VegMark = ({ veg, t }: { veg: boolean; t: { veg: string; nonVeg: string } }) => (
  <span
    aria-label={veg ? t.veg : t.nonVeg}
    role="img"
    className={cn(
      "grid size-3.5 shrink-0 place-items-center border",
      veg ? "border-go" : "border-exit",
    )}
  >
    <span className={cn("size-1.5 rounded-full", veg ? "bg-go" : "bg-exit")} />
  </span>
);

export function Checkout({
  show,
  locale,
  t,
  fnb,
  offers,
}: {
  show: ShowInfo;
  locale: Locale;
  t: BookingMessages;
  fnb: FnbItem[];
  offers: OfferChip[];
}) {
  const c = t.checkout;
  const router = useRouter();
  const still = useStillCut();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [cardBin, setCardBin] = useState("");
  const [idDeclared, setIdDeclared] = useState(false);
  const [contact, setContact] = useState({ phone: "", email: "", name: "" });
  const [touched, setTouched] = useState({ phone: false, email: false, submit: false });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "expired" | "error">("loading");
  const [pay, setPay] = useState<ButtonState>("idle");
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const [reload, setReload] = useState(0);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const seatsHref = `/${locale}/book/${show.id}`;

  const combos = fnb.filter((i) => i.isCombo);
  const singles = fnb.filter((i) => !i.isCombo);
  const fnbLines = useMemo(
    () =>
      Object.entries(qty)
        .filter(([, q]) => q > 0)
        .map(([itemId, q]) => ({ itemId, qty: q })),
    [qty],
  );
  const bin = /^\d{6}$/.test(cardBin) ? cardBin : undefined;
  const needs = quote?.offerError?.code;
  const idKind = code === "STUDENT" ? "student" : code === "SENIOR" ? "senior" : null;
  const order = useMemo(
    () => ({
      showId: show.id,
      fnb: fnbLines,
      offerCode: code,
      cardBin: bin,
      idDeclared: idDeclared && idKind ? idKind : undefined,
    }),
    [show.id, fnbLines, code, bin, idDeclared, idKind],
  );

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      const r = await post<Quote>("/api/checkout/quote", order).catch(() => null);
      if (!alive) return;
      if (r?.ok) {
        setQuote(r.json);
        setState("ready");
      } else setState(r && EXPIRED.has(r.json.error?.code ?? "") ? "expired" : "error");
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [order, reload]);

  const phoneOk = PHONE.test(contact.phone.trim());
  const emailOk = EMAIL.test(contact.email.trim());
  const phoneErr =
    contact.phone && (touched.phone || touched.submit) && !phoneOk ? c.phoneInvalid : null;
  const emailErr =
    contact.email && (touched.email || touched.submit) && !emailOk ? c.emailInvalid : null;
  const missing = touched.submit && !contact.phone && !contact.email ? c.contactRequired : null;

  const offerMessage = quote?.offerError
    ? c.offerErrors[quote.offerError.code] || quote.offerError.message
    : null;
  const b = quote?.breakdown;

  const onExpire = useCallback(() => {
    if (pay === "idle" && !pending) setState("expired");
  }, [pay, pending]);

  const leave = useCallback(
    (bookingId: string, token: string) => {
      setPay("success");
      raiseHouseLights();
      setTimeout(
        () =>
          router.push(`/${locale}/bookings/${bookingId}?t=${encodeURIComponent(token)}&fresh=1`),
        still ? 200 : 1100,
      );
    },
    [router, locale, still],
  );

  const failed = useCallback(
    (dismissed = false) => {
      if (pay === "success") return;
      setPending(null);
      setPay("idle");
      setReload((n) => n + 1);
      const left = quote ? new Date(quote.holdExpiresAt).getTime() - Date.now() : 0;
      toast({
        title: dismissed ? c.payDismissed : fmt(c.payFailed, { time: mmss(left) }),
        tone: dismissed ? "neutral" : "error",
      });
    },
    [quote, c, pay],
  );

  const submit = async () => {
    setTouched((x) => ({ ...x, submit: true }));
    if (!contact.phone && !contact.email) return phoneRef.current?.focus();
    if (contact.phone && !phoneOk) return phoneRef.current?.focus();
    if (contact.email && !emailOk) return emailRef.current?.focus();
    setPay("loading");
    const r = await post<PendingPayment>("/api/checkout", {
      ...order,
      offerCode: quote?.offerError ? null : code,
      contact: {
        phone: contact.phone || null,
        email: contact.email || "",
        name: contact.name || null,
      },
      language: locale,
    }).catch(() => null);
    if (!r?.ok) {
      setPay("idle");
      if (r && EXPIRED.has(r.json.error?.code ?? "")) return setState("expired");
      return toast({ title: r?.json.error?.message ?? c.loadError, tone: "error" });
    }
    setPending(r.json);
    setReload((n) => n + 1);
  };

  if (state === "expired")
    return (
      <main id="main" className="mx-auto max-w-[1440px] px-5 md:px-16">
        <ShowHeading show={show} locale={locale} t={t} step={3} backHref={seatsHref} />
        <EmptyState
          art="reel"
          className="py-24"
          title={c.expiredTitle}
          body={c.expiredBody}
          action={
            <Link
              href={seatsHref}
              className="bg-exit hover:bg-exit-ink inline-flex h-14 items-center gap-2 rounded-xs px-7 font-medium text-white transition-colors"
            >
              {c.repick}
            </Link>
          }
        />
      </main>
    );

  const total = b?.totalPaise ?? 0;
  const payLabel = fmt(c.pay, { amount: inr(total) });
  const payButton = (big: boolean) => (
    <Button
      variant="accent"
      size="lg"
      magnetic={big}
      className="w-full"
      state={pay}
      disabled={!b || state !== "ready"}
      onClick={submit}
    >
      {payLabel}
    </Button>
  );

  const line = (label: React.ReactNode, paise: number, tone?: string) => (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-2">{label}</dt>
      <dd className={cn("tabular font-mono", tone)}>
        {paise < 0 ? `−${inr(-paise)}` : inr(paise)}
      </dd>
    </div>
  );

  return (
    <main id="main" className="mx-auto max-w-[1440px] px-5 pb-36 md:px-16 lg:pb-24">
      <ShowHeading show={show} locale={locale} t={t} step={3} backHref={seatsHref} />

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-16 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <p className="font-display text-display-m mb-10 max-w-2xl text-[var(--fg)]">{c.title}</p>

          <Section n="01" title={c.fnbTitle} body={c.fnbBody}>
            <ul className="grid gap-px border border-[var(--line)] bg-[var(--line)] md:grid-cols-3">
              {combos.map((item, i) => {
                const q = qty[item.id] ?? 0;
                return (
                  <motion.li
                    key={item.id}
                    initial={still ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: stagger(i), duration: 0.32, ease: [0.2, 0.7, 0.1, 1] }}
                    className={cn(
                      "relative flex flex-col gap-3 p-5 transition-colors duration-300 md:min-h-52",
                      q ? "bg-house-2" : "bg-[var(--bg)]",
                    )}
                  >
                    <Selected on={q > 0} />
                    <div className="flex items-center gap-2">
                      <VegMark veg={item.veg} t={c} />
                      <span className="micro text-seat-prime">{c.combo}</span>
                    </div>
                    <div className="flex-1">
                      <p className="font-display text-[1.6rem] leading-tight">{item.name}</p>
                      <p className="mt-1 text-sm text-[var(--fg-3)]">{item.description}</p>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="tabular font-mono">{inr(item.pricePaise)}</span>
                      <Stepper
                        value={q}
                        max={10}
                        label={fmt(c.quantity, { item: item.name })}
                        onChange={(v) => setQty((x) => ({ ...x, [item.id]: v }))}
                      />
                    </div>
                  </motion.li>
                );
              })}
            </ul>
            <ul className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-10 md:grid-cols-2">
              {singles.map((item) => {
                const q = qty[item.id] ?? 0;
                return (
                  <li
                    key={item.id}
                    className="relative flex items-center gap-4 border-b border-[var(--line)] py-3.5 pl-3"
                  >
                    <Selected on={q > 0} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-start gap-2 leading-snug font-medium [&>span:first-child]:mt-1">
                        <VegMark veg={item.veg} t={c} />
                        <span>{item.name}</span>
                      </p>
                      <p className="mt-0.5 truncate text-sm text-[var(--fg-3)]">
                        {item.description}
                      </p>
                    </div>
                    <span className="tabular font-mono text-sm">{inr(item.pricePaise)}</span>
                    <Stepper
                      value={q}
                      max={10}
                      label={fmt(c.quantity, { item: item.name })}
                      onChange={(v) => setQty((x) => ({ ...x, [item.id]: v }))}
                    />
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section n="02" title={c.offerTitle}>
            <form
              className="flex max-w-xl items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const v = codeInput.trim().toUpperCase();
                setCode(v || null);
              }}
            >
              <Field
                className="flex-1"
                label={c.offerTitle}
                placeholder={c.offerPlaceholder}
                value={codeInput}
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) =>
                  setCodeInput(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 16),
                  )
                }
                error={
                  code && offerMessage && needs !== "card_required" && needs !== "id_required"
                    ? offerMessage
                    : null
                }
                style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.08em" }}
              />
              {code && !quote?.offerError && b?.offer ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCode(null);
                    setCodeInput("");
                  }}
                >
                  {c.remove}
                </Button>
              ) : (
                <Button type="submit" variant="outline" disabled={!codeInput}>
                  {c.apply}
                </Button>
              )}
            </form>

            <AnimatePresence initial={false}>
              {code && b?.offer && !quote?.offerError && (
                <motion.p
                  key="ok"
                  role="status"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 flex items-center gap-2"
                >
                  <svg viewBox="0 0 16 16" className="text-go size-4" aria-hidden>
                    <path
                      d="M3 8.5l3 3L13 4.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                  </svg>
                  {fmt(c.applied, { code: b.offer.code, amount: inr(b.discountPaise) })}
                </motion.p>
              )}
              {code && (needs === "card_required" || needs === "card_not_eligible" || bin) && (
                <motion.div
                  key="bin"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="max-w-xs overflow-hidden pt-5"
                >
                  <Field
                    label={c.cardBin}
                    inputMode="numeric"
                    autoComplete="off"
                    value={cardBin}
                    onChange={(e) => setCardBin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    hint={c.cardBinHint}
                    error={
                      needs === "card_not_eligible" ||
                      (needs === "card_required" && cardBin.length === 6)
                        ? offerMessage
                        : null
                    }
                    style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.12em" }}
                  />
                </motion.div>
              )}
              {code && idKind && (
                <motion.label
                  key="id"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-5 flex min-h-11 cursor-pointer items-center gap-3 overflow-hidden"
                >
                  <input
                    type="checkbox"
                    checked={idDeclared}
                    onChange={(e) => setIdDeclared(e.target.checked)}
                    className="accent-exit size-5"
                  />
                  <span>{idKind === "student" ? c.idStudent : c.idSenior}</span>
                </motion.label>
              )}
            </AnimatePresence>

            {offers.length > 0 && (
              <div className="mt-6">
                <p className="micro text-[var(--fg-3)]">{c.runningNow}</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {offers.map((o) => (
                    <li key={o.code}>
                      <button
                        type="button"
                        aria-pressed={code === o.code}
                        onClick={() => {
                          setCodeInput(o.code);
                          setCode(o.code);
                        }}
                        className={cn(
                          "group flex min-h-11 items-center gap-2.5 rounded-xs border px-3 text-left text-sm transition-colors",
                          code === o.code
                            ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]"
                            : "border-[var(--line)] hover:border-[var(--fg-3)]",
                        )}
                      >
                        <span className="font-mono text-xs tracking-[0.08em]">{o.code}</span>
                        <span
                          className={cn(
                            code === o.code
                              ? "opacity-80"
                              : "text-[var(--fg-3)] group-hover:text-[var(--fg)]",
                          )}
                        >
                          {o.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>

          <Section n="03" title={c.contactTitle} body={c.contactBody}>
            <div className="grid max-w-2xl gap-6 sm:grid-cols-2">
              <Field
                ref={phoneRef}
                label={c.phone}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="98250 12345"
                value={contact.phone}
                onChange={(e) =>
                  setContact((x) => ({
                    ...x,
                    phone: e.target.value.replace(/[^\d+\s-]/g, "").slice(0, 16),
                  }))
                }
                onBlur={() => setTouched((x) => ({ ...x, phone: true }))}
                hint={c.phoneHint}
                error={phoneErr ?? missing}
                style={{ fontFamily: "var(--font-mono)" }}
              />
              <Field
                ref={emailRef}
                label={c.email}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={contact.email}
                onChange={(e) =>
                  setContact((x) => ({ ...x, email: e.target.value.trim().slice(0, 200) }))
                }
                onBlur={() => setTouched((x) => ({ ...x, email: true }))}
                hint={c.emailHint}
                error={emailErr}
              />
              <Field
                className="sm:col-span-2 sm:max-w-sm"
                label={`${c.name} · ${c.optional}`}
                autoComplete="name"
                value={contact.name}
                onChange={(e) => setContact((x) => ({ ...x, name: e.target.value.slice(0, 80) }))}
              />
            </div>
          </Section>
        </div>

        <aside aria-label={c.orderTitle}>
          <div style={PAPER_VARS} className="bg-paper text-ink shadow-float lg:sticky lg:top-8">
            <div className="p-6">
              <div className="flex min-h-10 items-start justify-between gap-4">
                <p className="micro text-ink-3 pt-1">{c.orderTitle}</p>
                <ReelTimer
                  expiresAt={quote?.holdExpiresAt ?? null}
                  onExpire={onExpire}
                  label={t.heldFor}
                  className="[&_.micro]:text-ink-3"
                />
              </div>
              <p className="font-display mt-4 text-[1.75rem] leading-none">{show.film.title}</p>
              <p className="text-ink-3 tabular mt-2 font-mono text-xs">
                {showDate(show.startsAt, locale)} · {showTime(show.startsAt)} · {show.screen}
              </p>
              {b ? (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {b.seats.map((s) => (
                    <li
                      key={s.seatId}
                      className="bg-exit tabular rounded-xs px-2 py-1 font-mono text-[13px] font-semibold text-white"
                    >
                      {s.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <Skeleton className="bg-paper-2 mt-4 h-7 w-32" />
              )}
              {state === "error" ? (
                <div role="alert" className="border-exit mt-6 border-l-2 pl-3 text-sm">
                  <p>{c.loadError}</p>
                  <button
                    type="button"
                    className="mt-2 font-medium underline underline-offset-4"
                    onClick={() => setReload((n) => n + 1)}
                  >
                    {c.retry}
                  </button>
                </div>
              ) : b ? (
                <dl className="mt-6 flex flex-col gap-2 text-sm">
                  {line(`${c.tickets} × ${b.seats.length}`, b.ticketsPaise)}
                  <AnimatePresence initial={false}>
                    {b.fnb.map((f) => (
                      <motion.div
                        key={f.label}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        {line(`${f.label} × ${f.qty}`, f.totalPaise)}
                      </motion.div>
                    ))}
                    {b.discountPaise > 0 && (
                      <motion.div
                        key="offer"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        {line(
                          `${c.discount} · ${b.offer?.code ?? ""}`,
                          -b.discountPaise,
                          "text-go",
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {line(c.convenience, b.convenienceFeePaise)}
                  {line(c.gstOnFee, b.convenienceGstPaise)}
                </dl>
              ) : (
                <div className="mt-6 flex flex-col gap-2.5">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="bg-paper-2 h-4" />
                  ))}
                </div>
              )}
            </div>
            <Perforation />
            <div className="p-6">
              <div className="flex items-end justify-between gap-4">
                <p className="micro text-ink-3">{c.total}</p>
                <Odometer
                  value={total}
                  format={(v) => inr(v)}
                  className="font-mono text-[2rem] leading-none font-medium tracking-tight"
                />
              </div>
              {b && b.includedGstPaise > 0 && (
                <p className="text-ink-3 mt-2 text-right text-xs">
                  {fmt(c.includedGst, { amount: inr(b.includedGstPaise) })}
                </p>
              )}
              <div className="mt-6 hidden lg:block">{payButton(true)}</div>
              <p className="micro text-ink-3 mt-3 hidden items-center justify-center gap-2 lg:flex">
                <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
                  <rect
                    x="3"
                    y="7"
                    width="10"
                    height="7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                  <path
                    d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                </svg>
                {pending?.payment.provider === "razorpay" || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID
                  ? c.secureRazorpay
                  : c.secureTest}
              </p>
            </div>
          </div>
        </aside>
      </div>

      <div
        style={PAPER_VARS}
        className="bg-paper text-ink shadow-float fixed inset-x-0 bottom-0 z-40 lg:hidden"
      >
        <Perforation edge />
        <div className="flex items-center gap-4 pt-3 pr-[92px] pb-[max(1rem,env(safe-area-inset-bottom))] pl-5 sm:pr-[100px]">
          <div className="min-w-0 flex-1">
            <p className="micro text-ink-3">{c.total}</p>
            <Odometer
              value={total}
              format={(v) => inr(v)}
              className="mt-1 block font-mono text-2xl leading-none font-medium"
            />
          </div>
          <div className="w-[52%] max-w-64">{payButton(false)}</div>
        </div>
      </div>

      <PaymentSheet pending={pending} t={t} onPaid={leave} onFailed={failed} />
    </main>
  );
}
