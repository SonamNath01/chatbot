"use client";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { intervalAt } from "@/lib/booking/config";
import { fmt, type Locale } from "@/lib/i18n";
import { stagger } from "@/lib/motion";
import type { PriceBreakdown } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { cn, EmptyState, Field, toast, useStillCut, type ButtonState } from "@/components/ui";
import { RedeemPanel, type RedeemInput } from "@/components/account/redeem-panel";
import { Counter } from "./counter";
import { CountUp } from "./count-up";
import { FOOD } from "./food";
import { inr, showDate, showTime, type ShowInfo } from "./format";
import { HoldTimer } from "./hold-timer";
import { raiseHouseLights } from "./house-lights";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";
import { ReviewSheet, type Method, type PayOptions } from "./review-sheet";
import { BookBar, Spill } from "./seat-picker";
import { SeatStage } from "./seat-stage";
import "./checkout.css";

export interface FnbItem {
  id: string;
  slug: string;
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
export interface CheckoutOptions extends PayOptions {
  otp: boolean;
  demo: boolean;
  preShowMinutes: number;
}
interface Upgrades {
  recliner: { seatIds: string[]; labels: string[]; extraPaise: number } | null;
  quieter: { showId: string; startsAt: string; percent: number } | null;
}
interface Quote {
  breakdown: PriceBreakdown;
  holdExpiresAt: string;
  offerError: { code: string; message: string } | null;
}
type ApiError = { error?: { code?: string; message?: string; details?: unknown } };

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
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const SAVED = "mc.checkout.details";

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

const Photos = ({ item, sizes }: { item: FnbItem; sizes: string }) => {
  const photos = FOOD[item.slug];
  return photos ? (
    <div className="bk-food" aria-hidden>
      {photos.map((src) => (
        <span key={src.src}>
          <Image src={src} alt="" fill sizes={sizes} placeholder="blur" />
        </span>
      ))}
    </div>
  ) : null;
};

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
  options,
}: {
  show: ShowInfo;
  locale: Locale;
  t: BookingMessages;
  fnb: FnbItem[];
  offers: OfferChip[];
  options: CheckoutOptions;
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
  const [redeem, setRedeem] = useState<RedeemInput>({});
  const [state, setState] = useState<"loading" | "ready" | "expired" | "error">("loading");
  const [pay, setPay] = useState<ButtonState>("idle");
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const [reload, setReload] = useState(0);
  const [otp, setOtp] = useState<{
    phase: "idle" | "sent" | "verified";
    code: string;
    devCode?: string;
    error?: string | null;
    busy?: boolean;
    resume?: boolean;
  }>({ phase: "idle", code: "" });
  const [remember, setRemember] = useState(false);
  const [biz, setBiz] = useState({ on: false, company: "", gstin: "" });
  const [pickup, setPickup] = useState<"arrival" | "interval">("arrival");
  const [terms, setTerms] = useState(false);
  const [review, setReview] = useState(false);
  const [payFailed, setPayFailed] = useState(false);
  const [upiFor, setUpiFor] = useState<PendingPayment | null>(null);
  const [upgrades, setUpgrades] = useState<Upgrades | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const phoneRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const gstinRef = useRef<HTMLInputElement>(null);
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
  const quotePhone = PHONE.test(contact.phone.trim()) ? contact.phone.trim() : null;
  const order = useMemo(
    () => ({
      showId: show.id,
      fnb: fnbLines,
      offerCode: code,
      cardBin: bin,
      idDeclared: idDeclared && idKind ? idKind : undefined,
      redeem,
      language: locale,
      contact: quotePhone ? { phone: quotePhone } : undefined,
    }),
    [show.id, fnbLines, code, bin, idDeclared, idKind, redeem, locale, quotePhone],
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

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as typeof contact | null;
        if (!saved) return;
        setContact({ phone: saved.phone ?? "", email: saved.email ?? "", name: saved.name ?? "" });
        setRemember(true);
      } catch {}
    });
    return () => clearTimeout(timer);
  }, []);

  const loadUpgrades = useCallback(() => {
    post<Upgrades>("/api/checkout/upgrades", { showId: show.id })
      .then((r) => r.ok && setUpgrades(r.json))
      .catch(() => {});
  }, [show.id]);
  useEffect(loadUpgrades, [loadUpgrades]);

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
      setUpiFor(null);
      setPay("idle");
      setReload((n) => n + 1);
      if (dismissed) return toast({ title: c.payDismissed, tone: "neutral" });
      setPayFailed(true);
      setReview(true);
    },
    [c, pay],
  );

  const sendCode = async () => {
    setOtp((o) => ({ ...o, busy: true, error: null }));
    const r = await post<{ devCode?: string }>("/api/booking-otp/send", {
      phone: contact.phone,
    }).catch(() => null);
    if (!r?.ok) {
      setOtp((o) => ({ ...o, busy: false, error: r?.json.error?.message ?? c.loadError }));
      return;
    }
    setOtp((o) => ({ ...o, phase: "sent", code: "", devCode: r.json.devCode, busy: false }));
    setTimeout(() => otpRef.current?.focus(), 50);
  };

  const verifyCode = async () => {
    if (!/^\d{6}$/.test(otp.code)) return otpRef.current?.focus();
    setOtp((o) => ({ ...o, busy: true, error: null }));
    const r = await post("/api/booking-otp/verify", { phone: contact.phone, code: otp.code }).catch(
      () => null,
    );
    if (!r?.ok) {
      const code = r?.json.error?.code;
      setOtp((o) => ({
        ...o,
        busy: false,
        error:
          code === "OTP_EXPIRED" ? c.otpExpired : code === "OTP_WRONG" ? c.otpWrong : c.loadError,
      }));
      return;
    }
    const resume = otp.resume;
    setOtp({ phase: "verified", code: "" });
    if (resume) setReview(true);
  };

  const gstinOk = !biz.on || (biz.company.trim().length > 1 && GSTIN.test(biz.gstin));
  const submit = () => {
    setTouched((x) => ({ ...x, submit: true }));
    if (!contact.phone && !contact.email) return phoneRef.current?.focus();
    if (contact.phone && !phoneOk) return phoneRef.current?.focus();
    if (contact.email && !emailOk) return emailRef.current?.focus();
    if (!gstinOk) return gstinRef.current?.focus();
    if (!terms) return document.getElementById("bk-terms")?.focus();
    if (options.otp && contact.phone && otp.phase !== "verified" && otp.phase === "sent")
      return otpRef.current?.focus();
    setPayFailed(false);
    setReview(true);
  };

  const start = async (method: Method, shares: number) => {
    const r = await post<PendingPayment>("/api/checkout", {
      ...order,
      offerCode: quote?.offerError ? null : code,
      contact: {
        phone: contact.phone || null,
        email: contact.email || "",
        name: contact.name || null,
      },
      language: locale,
      payMode: method === "upi" ? "online" : method,
      shares: method === "split" ? shares : undefined,
      business: biz.on
        ? { company: biz.company.trim(), gstin: biz.gstin.trim().toUpperCase() }
        : null,
      fnbPickup: fnbLines.length ? pickup : null,
    }).catch(() => null);
    if (!r?.ok) {
      const err = r?.json.error?.code ?? "";
      if (r && EXPIRED.has(err)) return setState("expired");
      const details = r?.json.error?.details as { code?: string } | undefined;
      if (err === "PHONE_REQUIRED" || details?.code === "phone_required") {
        setReview(false);
        toast({ title: c.phoneNeeded, tone: "warning" });
        setTimeout(() => phoneRef.current?.focus(), 50);
        return;
      }
      if (err === "OTP_REQUIRED") {
        setReview(false);
        setOtp({ phase: "idle", code: "", resume: true });
        toast({ title: c.otpNeeded, tone: "warning" });
        await sendCode();
        return;
      }
      return void toast({
        title: err === "LIMIT_REACHED" ? c.limitReached : (r?.json.error?.message ?? c.loadError),
        tone: "error",
      });
    }
    try {
      if (remember) localStorage.setItem(SAVED, JSON.stringify(contact));
      else localStorage.removeItem(SAVED);
    } catch {}
    setReload((n) => n + 1);
    if (method === "counter" || method === "split") {
      setPay("success");
      router.push(
        `/${locale}/bookings/${r.json.bookingId}?t=${encodeURIComponent(r.json.accessToken)}`,
      );
      return;
    }
    setPay("loading");
    if (method === "upi") return setUpiFor(r.json);
    setReview(false);
    setPending(r.json);
  };

  const upgrade = async () => {
    const rec = upgrades?.recliner;
    if (!rec || !b) return;
    setUpgrading(true);
    const old = b.seats.map((s) => s.seatId);
    const json = (body: unknown, method: string) =>
      fetch("/api/holds", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    await json({ showId: show.id }, "DELETE").catch(() => null);
    const r = await json({ showId: show.id, seatIds: rec.seatIds }, "POST").catch(() => null);
    if (r?.ok)
      toast({ title: fmt(c.upgradeDone, { seats: rec.labels.join(", ") }), tone: "success" });
    else {
      await json({ showId: show.id, seatIds: old }, "POST").catch(() => null);
      toast({ title: c.upgradeFailed, tone: "warning" });
    }
    setUpgrading(false);
    setReload((n) => n + 1);
    loadUpgrades();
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

  const seatIds = b?.seats.map((s) => s.seatId) ?? [];
  const total = b?.totalPaise ?? 0;
  const payLabel = fmt(c.pay, { amount: inr(total) });
  const payButton = (
    <button
      type="button"
      className="bk-cta"
      disabled={!b || state !== "ready"}
      aria-busy={pay === "loading" || undefined}
      aria-describedby={touched.submit && !terms ? "bk-terms-err" : undefined}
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
      <SeatStage show={show} seats={seatIds} className="bk-co">
        <BookBar show={show} locale={locale} t={t} step={3} backHref={seatsHref} />

        <main id="main" className="bk-shell">
          <div className="bk-form">
            <h2 className="bk-title">{c.title}</h2>
            {options.demo && (
              <div className="bk-demo" role="note">
                <b>{c.demoTitle}</b>
                <p>{c.demoBody}</p>
              </div>
            )}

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
                    <Photos item={item} sizes="(max-width: 767px) 78vw, 40vw" />
                    <div className="bk-combo-text">
                      <h3>
                        <VegMark veg={item.veg} t={c} /> {item.name}
                      </h3>
                      <p>{item.description}</p>
                    </div>
                    <b className="bk-num">{inr(item.pricePaise)}</b>
                    {qtyCounter(item)}
                  </motion.li>
                ))}
              </ul>
              <ul className="bk-snacks">
                {singles.map((item) => (
                  <li key={item.id} data-on={(qty[item.id] ?? 0) > 0 || undefined}>
                    <Photos item={item} sizes="120px" />
                    <div>
                      <h3>
                        <VegMark veg={item.veg} t={c} /> {item.name}
                      </h3>
                      <p>{item.description}</p>
                    </div>
                    <b className="bk-num">{inr(item.pricePaise)}</b>
                    {qtyCounter(item)}
                  </li>
                ))}
              </ul>
              <AnimatePresence initial={false}>
                {fnbLines.length > 0 && (
                  <motion.fieldset key="pickup" {...grow} className="bk-pickup">
                    <legend>{c.pickupTitle}</legend>
                    <div className="bk-best-cats">
                      {(["arrival", "interval"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          className="bk-pill"
                          aria-pressed={pickup === p}
                          onClick={() => setPickup(p)}
                        >
                          {p === "arrival"
                            ? c.pickupArrival
                            : fmt(c.pickupInterval, {
                                time: showTime(
                                  intervalAt(
                                    show.startsAt,
                                    show.film.runtimeMin,
                                    options.preShowMinutes,
                                  ).toISOString(),
                                ),
                              })}
                        </button>
                      ))}
                    </div>
                  </motion.fieldset>
                )}
              </AnimatePresence>
            </Section>

            {(upgrades?.recliner || upgrades?.quieter) && (
              <Section title={c.upgradeTitle}>
                <ul className="bk-upgrades">
                  {upgrades.recliner && (
                    <li>
                      <div>
                        <h3>{c.upgradeRecliner}</h3>
                        <p>
                          {fmt(c.upgradeReclinerBody, {
                            count: upgrades.recliner.seatIds.length,
                            extra: inr(upgrades.recliner.extraPaise),
                          })}{" "}
                          <span className="bk-num">{upgrades.recliner.labels.join(", ")}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        className="bk-pill"
                        aria-busy={upgrading || undefined}
                        disabled={upgrading}
                        onClick={upgrade}
                      >
                        {upgrading ? <Dots /> : c.upgradeDo}
                      </button>
                    </li>
                  )}
                  {upgrades.quieter && (
                    <li>
                      <div>
                        <h3>
                          {fmt(c.quieterTitle, { time: showTime(upgrades.quieter.startsAt) })}
                        </h3>
                        <p>{fmt(c.quieterBody, { pct: upgrades.quieter.percent })}</p>
                      </div>
                      <Link href={`/${locale}/book/${upgrades.quieter.showId}`} className="bk-pill">
                        {c.quieterGo}
                      </Link>
                    </li>
                  )}
                </ul>
              </Section>
            )}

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
                      <path
                        d="m5 12.5 4.5 4.5L19 7.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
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
              <RedeemPanel
                locale={locale}
                value={redeem}
                onChange={setRedeem}
                credits={b?.credits}
              />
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
                  onChange={(e) => {
                    setContact((x) => ({
                      ...x,
                      phone: e.target.value.replace(/[^\d+\s-]/g, "").slice(0, 16),
                    }));
                    setOtp((o) =>
                      o.phase === "idle" && !o.error ? o : { phase: "idle", code: "" },
                    );
                  }}
                  onBlur={() => setTouched((x) => ({ ...x, phone: true }))}
                  hint={c.phoneHint}
                  error={phoneErr ?? missing}
                  className="bk-num"
                  trailing={
                    options.otp && phoneOk ? (
                      otp.phase === "verified" ? (
                        <span className="bk-verified">
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            aria-hidden
                          >
                            <path
                              d="m5 12.5 4.5 4.5L19 7.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          {c.verified}
                        </span>
                      ) : otp.phase === "idle" ? (
                        <button
                          type="button"
                          className="bk-pill bk-sm"
                          disabled={otp.busy}
                          onClick={sendCode}
                        >
                          {otp.busy ? <Dots /> : c.verify}
                        </button>
                      ) : null
                    ) : null
                  }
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
              <AnimatePresence initial={false}>
                {(otp.phase === "sent" || otp.error) && otp.phase !== "verified" && (
                  <motion.form
                    key="otp"
                    {...grow}
                    className="bk-otp"
                    onSubmit={(e) => {
                      e.preventDefault();
                      verifyCode();
                    }}
                  >
                    <Field
                      ref={otpRef}
                      label={c.codeLabel}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otp.code}
                      onChange={(e) =>
                        setOtp((o) => ({
                          ...o,
                          code: e.target.value.replace(/\D/g, "").slice(0, 6),
                          error: null,
                        }))
                      }
                      hint={
                        otp.devCode
                          ? fmt(c.codeDev, { code: otp.devCode })
                          : fmt(c.codeSent, {
                              phone: `•••••${contact.phone.replace(/\D/g, "").slice(-5)}`,
                            })
                      }
                      error={otp.error}
                      className="bk-num"
                      style={{ letterSpacing: "0.3em", fontWeight: 650 }}
                      trailing={
                        <button
                          type="submit"
                          className="bk-pill bk-sm"
                          disabled={otp.busy || otp.code.length !== 6}
                        >
                          {otp.busy ? <Dots /> : c.verify}
                        </button>
                      }
                    />
                    <button
                      type="button"
                      className="bk-link mt-2"
                      onClick={sendCode}
                      disabled={otp.busy}
                    >
                      {c.resendCode}
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
              <label className="bk-check">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>
                  {c.remember}
                  <span className="text-fg-3 block text-[13px]">{c.rememberHint}</span>
                </span>
              </label>
              <label className="bk-check">
                <input
                  type="checkbox"
                  checked={biz.on}
                  onChange={(e) => setBiz((x) => ({ ...x, on: e.target.checked }))}
                />
                <span>{c.business}</span>
              </label>
              <AnimatePresence initial={false}>
                {biz.on && (
                  <motion.div key="biz" {...grow} className="overflow-hidden">
                    <div className="grid max-w-2xl gap-5 pt-4 sm:grid-cols-2">
                      <Field
                        label={c.company}
                        autoComplete="organization"
                        value={biz.company}
                        onChange={(e) =>
                          setBiz((x) => ({ ...x, company: e.target.value.slice(0, 120) }))
                        }
                        error={touched.submit && biz.company.trim().length < 2 ? c.company : null}
                      />
                      <Field
                        ref={gstinRef}
                        label={c.gstin}
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={biz.gstin}
                        placeholder="24ABCDE1234F1Z5"
                        onChange={(e) =>
                          setBiz((x) => ({
                            ...x,
                            gstin: e.target.value
                              .toUpperCase()
                              .replace(/[^0-9A-Z]/g, "")
                              .slice(0, 15),
                          }))
                        }
                        error={
                          (touched.submit || biz.gstin.length === 15) && !GSTIN.test(biz.gstin)
                            ? c.gstinInvalid
                            : null
                        }
                        style={{ letterSpacing: "0.08em" }}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Section>

            <p className="bk-trust" role="note">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden
              >
                <path d="M12 3 4.5 6v5.5c0 4.4 3.2 8.3 7.5 9.5 4.3-1.2 7.5-5.1 7.5-9.5V6L12 3Z" />
                <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {c.neverAsk}
            </p>
          </div>

          <aside className="bk-order" aria-label={c.orderTitle}>
            <div className="bk-slot">
              <h3>{c.orderTitle}</h3>
              <HoldTimer
                expiresAt={quote?.holdExpiresAt ?? null}
                onExpire={onExpire}
                aria={t.heldAria}
                label={c.heldFor}
              />
            </div>
            <div className="bk-print">
              <div key={b ? "printed" : "blank"} className="bk-paper">
                <div className="bk-paper-head">
                  <div>
                    <h2>{show.film.title}</h2>
                    <p>
                      {showDate(show.startsAt, locale)} · {showTime(show.startsAt)}
                      <br />
                      {show.cinema.name}, {show.screen}
                    </p>
                  </div>
                  {b && (
                    <ul>
                      {b.seats.map((s) => (
                        <li key={s.seatId} className="bk-num">
                          {s.label}
                        </li>
                      ))}
                    </ul>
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
                    {b.credits?.map((cr) => (
                      <div key={cr.kind}>{line(cr.label, -cr.paise, true)}</div>
                    ))}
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
                {b?.deal && (
                  <p className="bk-note bk-save-note -mt-2 mb-3 text-right">
                    {fmt(c.dealLine, { pct: b.deal.percent })} · −{inr(b.deal.savedPaise)}
                  </p>
                )}
                {b && b.includedGstPaise > 0 && (
                  <details className="bk-tax -mt-2 mb-4">
                    <summary className="bk-note text-right">
                      {fmt(c.includedGst, { amount: inr(b.includedGstPaise) })}
                    </summary>
                    <dl className="bk-lines">
                      {!!b.ticketGstPaise && line(c.ticketGst, b.ticketGstPaise)}
                      {!!b.fnbGstPaise && line(c.fnbGst, b.fnbGstPaise)}
                    </dl>
                  </details>
                )}
              </div>
            </div>
            <div className="bk-order-pay">
              <label className="bk-check bk-terms">
                <input
                  id="bk-terms"
                  type="checkbox"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                  aria-invalid={(touched.submit && !terms) || undefined}
                />
                <span>
                  {c.terms}{" "}
                  <Link href={`/${locale}/help`} className="bk-link" target="_blank">
                    {c.termsLink}
                  </Link>
                </span>
              </label>
              {touched.submit && !terms && (
                <p id="bk-terms-err" className="bk-err" role="alert">
                  {c.termsNeeded}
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
            </div>
          </aside>
        </main>

        <div className="bk-dock">
          <div className="bk-info">
            <div className="bk-seats-line">
              <HoldTimer expiresAt={quote?.holdExpiresAt ?? null} aria={t.heldAria} />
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
      </SeatStage>

      <PaymentSheet pending={pending} t={t} onPaid={leave} onFailed={failed} />
      <ReviewSheet
        open={review}
        onClose={() => {
          setReview(false);
          setUpiFor(null);
          setPay("idle");
        }}
        t={t}
        locale={locale}
        show={show}
        b={b ?? null}
        contact={[contact.name, contact.phone, contact.email].filter(Boolean).join(" · ")}
        options={options}
        failed={payFailed}
        holdExpiresAt={quote?.holdExpiresAt ?? null}
        onStart={start}
        upiFor={upiFor}
        onPaid={leave}
      />
    </Spill>
  );
}
