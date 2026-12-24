"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SeatStage } from "@/components/booking/seat-stage";
import { KeptStub } from "@/components/ticket";
import { inr, showDate, showTime } from "@/components/booking/format";
import {
  Button,
  ButtonLink,
  Dialog,
  EmptyState,
  Field,
  toast,
  type ButtonState,
} from "@/components/ui";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { fmt, type Locale } from "@/lib/i18n";
import type { MyBooking, MyMaxData } from "@/lib/account/overview";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";
import { Settings } from "./settings";

const MOBILE = /^(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;

export function MyMax({
  data,
  locale,
  t,
}: {
  data: MyMaxData;
  locale: Locale;
  t: AccountMessages;
}) {
  const router = useRouter();
  const [leaving, setLeaving] = useState<ButtonState>("idle");
  const s = t.stats;
  const pass = data.profile.pass;
  const passLive = pass && pass.status !== "expired" && new Date(pass.renewsAt) > new Date();
  const signOut = async () => {
    setLeaving("loading");
    await api("/api/me/session", "DELETE");
    router.refresh();
  };

  const next = data.upcoming
    .filter((b) => b.status === "paid" || b.status === "checked_in")
    .sort((a, b) => a.show.startsAt.localeCompare(b.show.startsAt))[0];
  const head = (
    <div className="mx-head">
      <div>
        <p className="bk-kicker">{fmt(t.signedInAs, { phone: data.phone })}</p>
        <h1 className="bk-display">
          {data.profile.name ? fmt(t.hello, { name: data.profile.name }) : t.helloAnon}
        </h1>
      </div>
      <Button variant="outline" size="sm" state={leaving} onClick={signOut}>
        {t.signOut}
      </Button>
    </div>
  );

  return (
    <>
      {next && (
        <SeatStage
          showId={next.show.id}
          film={next.film.backdropUrl}
          seats={next.seats.map((x) => x.seatId)}
          house={0.35}
          frame={{ y: 0.46 }}
          phone={{ y: 0.42 }}
          className="bk-enjoy mx-next"
        >
          {head}
          <ul data-stage-ui>
            <BookingCard b={next} i={0} live next data={data} locale={locale} t={t} />
          </ul>
        </SeatStage>
      )}
      <div className="bk-wrap">
        {!next && head}
        <div className="mx-stats">
          <Link href={`/${locale}/club`} className="mx-stat" data-accent>
            <span>{s.points}</span>
            <b>{data.points.toLocaleString("en-IN")}</b>
            <small>
              {fmt(s.pointsWorth, {
                amount: inr(data.points * data.settings.club.pointValuePaise),
              })}
            </small>
          </Link>
          <div className="mx-stat">
            <span>{s.wallet}</span>
            <b>{inr(data.walletPaise)}</b>
            <small>{s.walletNote}</small>
          </div>
          <Link href={`/${locale}/pass`} className="mx-stat">
            <span>{s.pass}</span>
            <b>{passLive ? data.filmsLeft : "–"}</b>
            <small>{passLive ? fmt(s.passFilms, { n: data.filmsLeft }) : s.passNone}</small>
          </Link>
          <div className="mx-stat">
            <span>{s.paperless}</span>
            <b>{data.paperless}</b>
            <small>{fmt(s.paperlessNote, { n: data.paperless })}</small>
          </div>
        </div>

        <nav aria-label={t.myMax} className="mx-tags mt-6!">
          {(
            [
              ["me/diary", t.links.diary],
              ["gift-cards", t.links.giftCards],
              ["club", t.links.club],
              ["pass", t.links.pass],
              ["refer", t.links.refer],
            ] as const
          ).map(([href, label]) => (
            <Link key={href} href={`/${locale}/${href}`} className="bk-pill">
              {label}
            </Link>
          ))}
        </nav>

        <Bookings data={data} skip={next?.id} locale={locale} t={t} />
        <Settings data={data} locale={locale} t={t} />
      </div>
    </>
  );
}

function Bookings({
  data,
  skip,
  locale,
  t,
}: {
  data: MyMaxData;
  skip?: string;
  locale: Locale;
  t: AccountMessages;
}) {
  const b = t.bookings;
  if (!data.upcoming.length && !data.past.length)
    return (
      <section className="mx-sec">
        <h2 className="bk-h3">{b.title}</h2>
        <EmptyState
          art="ticket"
          title={b.empty}
          body={b.emptyBody}
          action={
            <ButtonLink href={`/${locale}/movies`} variant="accent">
              {b.browse}
            </ButtonLink>
          }
        />
      </section>
    );
  return (
    <>
      {(
        [
          [b.upcoming, data.upcoming.filter((x) => x.id !== skip), true],
          [b.past, data.past, false],
        ] as const
      ).map(([label, list, live]) =>
        list.length ? (
          <section key={label} className="mx-sec">
            <h2 className="bk-h3">{label}</h2>
            <ul className="ks-wall">
              {list.map((x, i) => (
                <BookingCard key={x.id} b={x} i={i} live={live} data={data} locale={locale} t={t} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </>
  );
}

function BookingCard({
  b,
  i,
  live,
  next,
  data,
  locale,
  t,
}: {
  b: MyBooking;
  i: number;
  live: boolean;
  next?: boolean;
  data: MyMaxData;
  locale: Locale;
  t: AccountMessages;
}) {
  const m = t.bookings;
  const router = useRouter();
  const still = useStillCut();
  const [dialog, setDialog] = useState<"send" | "refund" | null>(null);
  const [again, setAgain] = useState(false);
  const [holding, setHolding] = useState<string | null>(null);
  const ok = b.status === "paid" || b.status === "checked_in";
  const href = `/${locale}/bookings/${b.id}?t=${encodeURIComponent(b.token)}`;
  const q = `?t=${encodeURIComponent(b.token)}`;
  const shows = data.again
    .filter((s) => s.filmId === b.film.id && s.cinemaId === b.cinema.id)
    .slice(0, 6);

  const repeat = async (showId: string) => {
    setHolding(showId);
    const r = await api<{ ok: boolean; mode: "same" | "preferred" | "none" }>(
      "/api/me/repeat",
      "POST",
      { showId, count: b.seats.length },
    );
    if (r.ok && r.json.ok) {
      toast({ title: r.json.mode === "same" ? m.sameSeats : m.preferred, tone: "success" });
      return router.push(`/${locale}/book/${showId}/checkout`);
    }
    setHolding(null);
    if (r.ok) {
      toast({ title: m.noSeats, tone: "warning" });
      return router.push(`/${locale}/book/${showId}`);
    }
    toast({ title: r.status === 429 ? t.errors.rateLimited : t.errors.generic, tone: "error" });
  };

  return (
    <motion.li
      className="mx-booking list-none"
      initial={still ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 8) * 0.04 }}
    >
      <KeptStub
        href={href}
        title={b.film.title}
        image={b.film.posterUrl}
        when={`${showDate(b.show.startsAt, locale)}, ${showTime(b.show.startsAt)}`}
        where={b.cinema.name}
        seats={b.seats.map((s) => s.label)}
        paid={inr(b.totalPaise)}
        status={b.status === "paid" ? undefined : (m.status[b.status] ?? b.status)}
        off={!ok}
        next={next}
      />
      {ok && (
        <div className="mx-actions">
          {live && (
            <Link href={href} className="bk-pill">
              {m.open}
            </Link>
          )}
          {live && b.status === "paid" && (
            <button type="button" className="bk-pill" onClick={() => setDialog("send")}>
              {m.send}
            </button>
          )}
          {live && b.refund && (
            <button
              type="button"
              className="bk-pill mx-pill-danger"
              onClick={() => setDialog("refund")}
            >
              {m.refund}
            </button>
          )}
          {live && data.wallet.google && (
            <a href={`/api/me/bookings/${b.id}/wallet-pass${q}&type=google`} className="bk-pill">
              {m.walletGoogle}
            </a>
          )}
          {live && data.wallet.apple && (
            <a href={`/api/me/bookings/${b.id}/wallet-pass${q}&type=apple`} className="bk-pill">
              {m.walletApple}
            </a>
          )}
          <a
            href={`/api/me/share/${b.id}${q}&lang=${locale}`}
            target="_blank"
            rel="noopener"
            className="bk-pill"
          >
            {m.share}
          </a>
          {!live && (
            <button
              type="button"
              className="bk-pill"
              aria-expanded={again}
              onClick={() => setAgain((a) => !a)}
            >
              {m.again}
            </button>
          )}
        </div>
      )}
      {again && (
        <div className="mt-3">
          <p className="text-fg-3 text-[13.5px]">{m.againTitle}</p>
          {shows.length ? (
            <div className="mx-again">
              {shows.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="bk-pill"
                  disabled={!!holding}
                  aria-busy={holding === s.id || undefined}
                  onClick={() => repeat(s.id)}
                >
                  {holding === s.id ? (
                    <span className="bk-dots" aria-label={m.holding}>
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    <>
                      <span>{showDate(s.startsAt, locale)}</span>
                      <b className="bk-num">{showTime(s.startsAt)}</b>
                    </>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[14.5px]">{m.againNone}</p>
          )}
        </div>
      )}
      <SendDialog
        open={dialog === "send"}
        onClose={() => setDialog(null)}
        bookingId={b.id}
        fromName={data.profile.name}
        t={t}
      />
      {b.refund && (
        <RefundDialog
          open={dialog === "refund"}
          onClose={() => setDialog(null)}
          bookingId={b.id}
          refund={b.refund}
          t={t}
        />
      )}
    </motion.li>
  );
}

function SendDialog({
  open,
  onClose,
  bookingId,
  fromName,
  t,
}: {
  open: boolean;
  onClose: () => void;
  bookingId: string;
  fromName: string | null;
  t: AccountMessages;
}) {
  const m = t.bookings;
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const phoneErr = tried && !MOBILE.test(phone.trim()) ? t.signIn.invalidPhone : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (!MOBILE.test(phone.trim())) return;
    setState("loading");
    const r = await api(`/api/me/bookings/${bookingId}/send`, "POST", {
      phone,
      name: name.trim() || undefined,
      from: fromName ?? undefined,
    });
    if (!r.ok) {
      setState("idle");
      return setError(r.status === 429 ? t.errors.rateLimited : t.errors.generic);
    }
    setState("success");
    toast({ title: fmt(m.sent, { name: name.trim() || phone }), tone: "success" });
    setTimeout(() => {
      onClose();
      setState("idle");
      setPhone("");
      setName("");
      setTried(false);
    }, 500);
  };

  return (
    <Dialog open={open} onClose={onClose} title={m.sendTitle} description={m.sendBody}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label={m.friendPhone}
          type="tel"
          inputMode="tel"
          value={phone}
          error={phoneErr}
          onChange={(e) => setPhone(e.target.value.slice(0, 16))}
        />
        <Field
          label={m.friendName}
          value={name}
          autoComplete="off"
          onChange={(e) => setName(e.target.value.slice(0, 60))}
        />
        {error && (
          <p role="alert" className="bk-alert my-0!">
            {error}
          </p>
        )}
        <Button type="submit" variant="accent" size="lg" state={state} className="w-full">
          {m.sendCta}
        </Button>
      </form>
    </Dialog>
  );
}

function RefundDialog({
  open,
  onClose,
  bookingId,
  refund,
  t,
}: {
  open: boolean;
  onClose: () => void;
  bookingId: string;
  refund: { refundPaise: number; policyText: string };
  t: AccountMessages;
}) {
  const m = t.bookings;
  const router = useRouter();
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setState("loading");
    setError(null);
    const r = await api(`/api/me/bookings/${bookingId}/wallet-refund`, "POST", { confirm: true });
    if (!r.ok) {
      setState("idle");
      return setError(r.json.error?.message ?? t.errors.generic);
    }
    setState("success");
    toast({ title: m.refunded, body: inr(refund.refundPaise), tone: "success" });
    onClose();
    router.refresh();
  };

  return (
    <Dialog open={open} onClose={onClose} title={m.refundTitle} description={m.refundBody}>
      <p className="bk-gw-amount">{inr(refund.refundPaise)}</p>
      <p className="text-fg-3 mt-2 text-sm">{refund.policyText}</p>
      {error && (
        <p role="alert" className="bk-alert">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-2">
        <Button variant="accent" size="lg" state={state} onClick={confirm} className="w-full">
          {m.refundCta}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={state !== "idle"} className="w-full">
          {m.keep}
        </Button>
      </div>
    </Dialog>
  );
}
