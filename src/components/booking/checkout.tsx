"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import { stagger } from "@/lib/motion";
import type { PriceBreakdown } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { cn, EmptyState, Field, toast, useStillCut, type ButtonState } from "@/components/ui";
import { Counter } from "./counter";
import { CountUp } from "./count-up";
import { inr, mmss, type ShowInfo } from "./format";
import { HoldTimer } from "./hold-timer";
import { raiseHouseLights } from "./house-lights";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";
import { BookBar, FilmMini, Spill } from "./seat-picker";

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
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bk-sec">
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

const VegMark = ({ veg, t }: { veg: boolean; t: { veg: string; nonVeg: string } }) => (
  <span
    role="img"
    aria-label={veg ? t.veg : t.nonVeg}
    className="bk-veg"
    data-veg={veg || undefined}
  >
    <i />
  </span>
);

const Dots = () => (
  <span className="bk-dots" aria-hidden>
    <i />
    <i />
    <i />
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

  const qtyCounter = (item: FnbItem) => (
    <Counter
      value={qty[item.id] ?? 0}
      max={10}
      label={fmt(c.quantity, { item: item.name })}
      less={fmt(t.map.less, { what: fmt(c.quantity, { item: item.name }) })}
      more={fmt(t.map.more, { what: fmt(c.quantity, { item: item.name }) })}
      onChange={(v) => setQty((x) => ({ ...x, [item.id]: v }))}
    />
  );

  if (state === "expired")
    return (
      <Spill color={show.film.spill}>
        <BookBar show={show} locale={locale} t={t} step={3} backHref={seatsHref} />
        <main id="main" className="bk-shell bk-solo">
          <EmptyState
            art="seats"
            title={c.expiredTitle}
            body={c.expiredBody}
            action={
              <Link href={seatsHref} className="bk-cta w-auto">
                {c.repick}
              </Link>
            }
          />
        </main>
      </Spill>
    );

  const total = b?.totalPaise ?? 0;
  const payLabel = fmt(c.pay, { amount: inr(total) });
  const payButton = (
    <button
      type="button"
      className="bk-cta"
      disabled={!b || state !== "ready"}
      aria-busy={pay === "loading" || undefined}
      onClick={pay === "idle" ? submit : undefined}
    >
      {pay === "loading" ? (
        <Dots />
      ) : pay === "success" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
      {payLabel}
    </button>
  );

  const line = (label: React.ReactNode, paise: number, save?: boolean) => (
    <div className={cn("bk-line", save && "bk-save")}>
      <dt>{label}</dt>
      <dd className="bk-num">{paise < 0 ? `−${inr(-paise)}` : inr(paise)}</dd>
    </div>
  );
  const grow = {
    initial: { opacity: 0, height: 0 },
    animate: { opacity: 1, height: "auto" },
    exit: { opacity: 0, height: 0 },
  };
  const secure =
    pending?.payment.provider === "razorpay" || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID
      ? c.secureRazorpay
      : c.secureTest;

  return (
    <Spill color={show.film.spill}>
      <BookBar
        show={show}
        locale={locale}
        t={t}
        step={3}
        backHref={seatsHref}
        aside={<HoldTimer expiresAt={quote?.holdExpiresAt ?? null} aria={t.heldAria} />}
      />

      <main id="main" className="bk-shell">
        <div className="min-w-0">
          <h2 className="bk-title">{c.title}</h2>

          <Section title={c.fnbTitle} body={c.fnbBody}>
            <ul className="bk-combos">
              {combos.map((item, i) => (
                <motion.li
                  key={item.id}
                  initial={still ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: stagger(i), duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="bk-combo"
                  data-on={(qty[item.id] ?? 0) > 0 || undefined}
                >
                  <div className="flex items-center gap-2">
                    <VegMark veg={item.veg} t={c} />
                    <span className="bk-tag">{c.combo}</span>
                  </div>
                  <div className="flex-1">
                    <h3>{item.name}</h3>
                    <p>{item.description}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="bk-num font-[650]">{inr(item.pricePaise)}</span>
                    {qtyCounter(item)}
                  </div>
                </motion.li>
              ))}
            </ul>
            <ul className="bk-snacks">
              {singles.map((item) => (
                <li key={item.id} data-on={(qty[item.id] ?? 0) > 0 || undefined}>
                  <VegMark veg={item.veg} t={c} />
                  <div className="min-w-0 flex-1">
                    <p className="font-[600]">{item.name}</p>
                    <p className="text-fg-3 truncate text-sm">{item.description}</p>
                  </div>
                  <span className="bk-num text-sm font-[600]">{inr(item.pricePaise)}</span>
                  {qtyCounter(item)}
                </li>
              ))}
            </ul>
          </Section>

          <Section title={c.offerTitle}>
            {offers.length > 0 && (
              <div className="mb-5">
                <p className="text-fg-2 mb-3 text-[14px] font-[560]">{c.runningNow}</p>
                <ul className="bk-offers">
                  {offers.map((o) => (
                    <li key={o.code}>
                      <button
                        type="button"
                        aria-pressed={code === o.code}
                        onClick={() => {
                          setCodeInput(o.code);
                          setCode(o.code);
                        }}
                      >
                        <b>{o.code}</b>
                        <span>{o.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <form
              className="flex max-w-xl items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setCode(codeInput.trim().toUpperCase() || null);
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
                style={{ letterSpacing: "0.06em", fontWeight: 600 }}
                trailing={
                  code && !quote?.offerError && b?.offer ? (
                    <button
                      type="button"
                      className="bk-pill bk-sm"
                      onClick={() => {
                        setCode(null);
                        setCodeInput("");
                      }}
                    >
                      {c.remove}
                    </button>
                  ) : (
                    <button type="submit" className="bk-pill bk-sm" disabled={!codeInput}>
                      {c.apply}
                    </button>
                  )
                }
              />
            </form>

            <AnimatePresence initial={false}>
              {code && b?.offer && !quote?.offerError && (
                <motion.p key="ok" role="status" {...grow} className="bk-applied">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden
                  >
                    <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {fmt(c.applied, { code: b.offer.code, amount: inr(b.discountPaise) })}
                </motion.p>
              )}
              {code && (needs === "card_required" || needs === "card_not_eligible" || bin) && (
                <motion.div key="bin" {...grow} className="max-w-xs overflow-hidden pt-5">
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
                    style={{ letterSpacing: "0.14em" }}
                  />
                </motion.div>
              )}
              {code && idKind && (
                <motion.label key="id" {...grow} className="bk-check">
                  <input
                    type="checkbox"
                    checked={idDeclared}
                    onChange={(e) => setIdDeclared(e.target.checked)}
                  />
                  <span>{idKind === "student" ? c.idStudent : c.idSenior}</span>
                </motion.label>
              )}
            </AnimatePresence>
          </Section>

          <Section title={c.contactTitle} body={c.contactBody}>
            <div className="grid max-w-2xl gap-5 sm:grid-cols-2">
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
                className="bk-num"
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

        <aside className="bk-summary bk-order" aria-label={c.orderTitle}>
          <FilmMini show={show} locale={locale} />
          <div className="bk-picked">
            <div className="bk-picked-head">
              <h3>{c.orderTitle}</h3>
              <HoldTimer
                expiresAt={quote?.holdExpiresAt ?? null}
                onExpire={onExpire}
                aria={t.heldAria}
              />
            </div>
            {b ? (
              <ul className="bk-chips">
                {b.seats.map((s) => (
                  <li key={s.seatId} className="bk-chip bk-num">
                    {s.label}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="bk-chips" aria-hidden>
                <span className="bk-bone w-24" />
              </div>
            )}
          </div>
          {state === "error" ? (
            <div role="alert" className="bk-alert">
              <p>{c.loadError}</p>
              <button
                type="button"
                className="bk-pill bk-sm"
                onClick={() => setReload((n) => n + 1)}
              >
                {c.retry}
              </button>
            </div>
          ) : b ? (
            <dl className="bk-lines">
              {line(`${c.tickets} × ${b.seats.length}`, b.ticketsPaise)}
              <AnimatePresence initial={false}>
                {b.fnb.map((f) => (
                  <motion.div key={f.label} {...grow} className="overflow-hidden">
                    {line(`${f.label} × ${f.qty}`, f.totalPaise)}
                  </motion.div>
                ))}
                {b.discountPaise > 0 && (
                  <motion.div key="offer" {...grow} className="overflow-hidden">
                    {line(`${c.discount} · ${b.offer?.code ?? ""}`, -b.discountPaise, true)}
                  </motion.div>
                )}
              </AnimatePresence>
              {line(c.convenience, b.convenienceFeePaise)}
              {line(c.gstOnFee, b.convenienceGstPaise)}
            </dl>
          ) : (
            <div className="bk-lines" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="bk-bone" />
              ))}
            </div>
          )}
          <div className="bk-total">
            <span>{c.total}</span>
            <b aria-live="polite">
              <CountUp paise={total} className="bk-num" />
            </b>
          </div>
          {b && b.includedGstPaise > 0 && (
            <p className="bk-note -mt-2 mb-4 text-right">
              {fmt(c.includedGst, { amount: inr(b.includedGstPaise) })}
            </p>
          )}
          {payButton}
          <p className="bk-note bk-secure">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
              <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
            </svg>
            {secure}
          </p>
        </aside>
      </main>

      <div className="bk-dock bk-material">
        <div className="bk-info">
          <div className="bk-seats-line">
            {!b
              ? c.orderTitle
              : b.seats.length === 1
                ? t.seats.countOne
                : fmt(t.seats.count, { n: b.seats.length })}
          </div>
          <b className="bk-seats-sum">{b?.seats.map((s) => s.label).join(", ")}</b>
        </div>
        {payButton}
      </div>

      <PaymentSheet pending={pending} t={t} onPaid={leave} onFailed={failed} />
    </Spill>
  );
}
