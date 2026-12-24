"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import type { SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { SeatMap } from "@/components/seat-map";
import { SeatShortcuts } from "@/components/account/seat-shortcuts";
import { Aisle, Button, Dialog, toast } from "@/components/ui";
import { hallFromMap, Stage } from "@/components/world";
import { CountUp } from "./count-up";
import { showDate, showTime, type OtherShow, type ShowInfo } from "./format";
import { HoldTimer } from "./hold-timer";
import { SitView } from "./sit-view";
import { useHall, usePlanFrame } from "./use-hall";
import "./hall.css";

const tmdb = (src: string) => !src.startsWith("https://image.tmdb.org/");

/** The film's light spilling into the room, on every booking page. */
export function Spill({ color, children }: { color: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    requestAnimationFrame(() => el?.style.setProperty("--spill", color));
  }, [color]);
  return (
    <div ref={ref} className="bk-page">
      {children}
    </div>
  );
}

export function BookBar({
  show,
  locale,
  t,
  step,
  backHref,
}: {
  show: ShowInfo;
  locale: Locale;
  t: BookingMessages;
  step: number;
  backHref: string;
}) {
  const steps = t.steps.slice(1);
  return (
    <header className="bk-bar">
      <Link
        className="bk-icon-btn"
        href={backHref}
        aria-label={step === 2 ? t.changeShow : t.steps[step - 2]}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="m15 5-7 7 7 7" />
        </svg>
      </Link>
      <div className="bk-what">
        <h1>{show.film.title}</h1>
        <p className="bk-num">
          {showDate(show.startsAt, locale)} · {showTime(show.startsAt)} · {show.screen},{" "}
          {show.cinema.name}
        </p>
      </div>
      <div className="bk-steps">
        <span aria-hidden>{steps[step - 2]}</span>
        <Aisle total={steps.length} at={step - 1} label={t.stepsLabel} />
        <ol className="sr-only" aria-label={t.stepsLabel}>
          {steps.map((s, i) => (
            <li key={s} aria-current={i + 2 === step ? "step" : undefined}>
              {s}
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}

export function FilmMini({ show, locale }: { show: ShowInfo; locale: Locale }) {
  return (
    <div className="bk-film-mini">
      <div className="bk-poster">
        <Image
          src={show.film.poster}
          alt=""
          fill
          sizes="62px"
          unoptimized={tmdb(show.film.poster)}
        />
      </div>
      <div>
        <h2>{show.film.title}</h2>
        <p>
          {show.cinema.name}
          <br />
          {show.screen} · {showDate(show.startsAt, locale)}, {showTime(show.startsAt)}
          <br />
          {show.film.certificate} · {show.language}
        </p>
      </div>
    </div>
  );
}

export function SeatPicker({
  show,
  others,
  locale,
  t,
}: {
  show: ShowInfo;
  others: OtherShow[];
  locale: Locale;
  t: BookingMessages;
}) {
  const router = useRouter();
  const [seats, setSeats] = useState<SeatMapSeat[]>([]);
  const [stranded, setStranded] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [mapKey, setMapKey] = useState(0);
  const [warn, setWarn] = useState(false);
  const [going, setGoing] = useState(false);
  const [live, setLive] = useState<{
    map: SeatMapData;
    toggle: (seat: SeatMapSeat) => Promise<void>;
  } | null>(null);
  const [sitting, setSitting] = useState<string | null>(null);
  const hall = useHall();
  const map = live?.map ?? null;
  const spec = useMemo(() => map && hallFromMap(map), [map]);
  const frame = usePlanFrame(map);
  const switchRef = useRef<HTMLElement>(null);
  const [change, setChange] = useState<{
    id: string;
    token: string | null;
    code: string;
    count: number;
  } | null>(null);
  const changeQuery = change
    ? `?change=${change.id}${change.token ? `&t=${encodeURIComponent(change.token)}` : ""}`
    : "";
  const checkoutHref = change
    ? `/${locale}/bookings/${change.id}/change?to=${show.id}${change.token ? `&t=${encodeURIComponent(change.token)}` : ""}`
    : `/${locale}/book/${show.id}/checkout`;

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("change");
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    const token = sp.get("t");
    fetch(`/api/bookings/${id}${token ? `?t=${encodeURIComponent(token)}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (j: { booking?: { code: string; seats: unknown[] } } | null) =>
          j?.booking &&
          setChange({ id, token, code: j.booking.code, count: j.booking.seats.length }),
      )
      .catch(() => {});
  }, []);

  const total = seats.reduce((s, x) => s + x.pricePaise, 0);
  const groups = Object.entries(
    seats.reduce<Record<string, { n: number; paise: number }>>((m, s) => {
      const g = (m[s.category] ??= { n: 0, paise: 0 });
      g.n++;
      g.paise += s.pricePaise;
      return m;
    }, {}),
  ) as [SeatCategory, { n: number; paise: number }][];

  useEffect(() => {
    const nav = switchRef.current;
    const el = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && el) nav.scrollLeft = el.offsetLeft - nav.clientWidth / 2 + el.offsetWidth / 2;
  }, []);

  const onSelection = useCallback(
    (
      sel: SeatMapSeat[],
      info: {
        stranded: string[];
        map: SeatMapData;
        toggle: (seat: SeatMapSeat) => Promise<void>;
      },
    ) => {
      setLive({ map: info.map, toggle: info.toggle });
      setSeats([...sel].sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number));
      setStranded(info.stranded);
      if (sel.length) router.prefetch(checkoutHref);
    },
    [router, checkoutHref],
  );

  const onSit = useCallback((s: SeatMapSeat) => setSitting(s.id), []);
  const stand = () => {
    const id = sitting;
    setSitting(null);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-seat-id="${id}"]`)?.focus({ preventScroll: true }),
    );
  };

  const onExpire = useCallback(() => {
    toast({ title: t.seats.holdExpired, tone: "warning" });
    setExpiresAt(null);
    setMapKey((k) => k + 1);
  }, [t]);

  const go = (force = false) => {
    if (!seats.length) return;
    if (!force && stranded.length) return setWarn(true);
    setWarn(false);
    setGoing(true);
    router.push(checkoutHref);
  };

  const cta = (
    <button
      type="button"
      className="bk-cta"
      disabled={!seats.length}
      aria-busy={going || undefined}
      onClick={() => go()}
    >
      {going ? (
        <span className="bk-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      ) : null}
      {change ? t.change.review : t.seats.continue}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M5 12h14m-6-6 6 6-6 6" />
      </svg>
    </button>
  );

  const list = others.some((o) => o.id === show.id)
    ? others
    : [{ id: show.id, startsAt: show.startsAt, screen: show.screen }, ...others].sort((a, b) =>
        a.startsAt.localeCompare(b.startsAt),
      );

  const sat = hall === "on" ? sitting : null;
  return (
    <Spill color={show.film.spill}>
      <Stage
        view={sat ? "seat" : "plan"}
        seatId={sat}
        film={show.film.backdrop}
        hall={spec}
        house={sat ? 0 : 0.5}
        pick={hall === "on" && !sat}
        frame={sat ? undefined : frame}
        phone={sat ? { y: 0.4 } : frame}
        className="bk-hall bk-pick"
        data-hall={hall}
        data-sitting={sat ? "" : undefined}
      >
        {hall !== "off" && <div className="bk-hall-pick" data-stage-pick aria-hidden />}
        {hall === "wait" && (
          <div className="bk-hall-wait" aria-hidden>
            <Image
              src={show.film.backdrop}
              alt=""
              fill
              sizes="50vw"
              unoptimized={tmdb(show.film.backdrop)}
            />
          </div>
        )}
        <div className="bk-hall-top" inert={!!sat}>
          <BookBar
            show={show}
            locale={locale}
            t={t}
            step={2}
            backHref={`/${locale}/movies/${show.film.slug}`}
          />
          {change && (
            <div className="bk-change-banner" role="status">
              <p>{fmt(t.change.banner, { code: change.code, count: change.count })}</p>
              <Link
                href={`/${locale}/bookings/${change.id}${change.token ? `?t=${encodeURIComponent(change.token)}` : ""}`}
                className="bk-pill bk-sm"
              >
                {t.change.cancel}
              </Link>
            </div>
          )}
        </div>

        <main id="main" className="bk-shell" data-stage-ui inert={!!sat}>
          <SeatMap
            key={mapKey}
            showId={show.id}
            labels={t.map}
            backdrop={show.film.backdrop}
            onSelectionChange={onSelection}
            onHeld={setExpiresAt}
            onSubmit={() => go()}
            onSit={hall === "on" ? onSit : null}
            lead={
              list.length > 1 && (
                <nav ref={switchRef} className="bk-switch" aria-label={t.seats.otherTimes}>
                  {list.map((o) => (
                    <Link
                      key={o.id}
                      href={`/${locale}/book/${o.id}${changeQuery}`}
                      aria-current={o.id === show.id ? "page" : undefined}
                      replace
                    >
                      <b className="bk-num">{showTime(o.startsAt)}</b>
                      <span>{o.screen}</span>
                    </Link>
                  ))}
                </nav>
              )
            }
          />

          <aside className="bk-summary" aria-label={t.seats.yourSeats}>
            {hall === "off" && <FilmMini show={show} locale={locale} />}
            {!change && <SeatShortcuts showId={show.id} locale={locale} />}
            <div className="bk-picked">
              <div className="bk-picked-head">
                <h3>{t.seats.yourSeats}</h3>
                <HoldTimer
                  expiresAt={expiresAt}
                  onExpire={onExpire}
                  aria={t.heldAria}
                  label={t.checkout.heldFor}
                />
              </div>
              {seats.length ? (
                <ul className="bk-chips" aria-live="polite">
                  {seats.map((s) => (
                    <li key={s.id} className="bk-chip bk-num">
                      {s.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="bk-empty">{t.seats.empty}</p>
              )}
            </div>
            {groups.length > 0 && (
              <dl className="bk-lines">
                {groups.map(([cat, g]) => (
                  <div key={cat} className="bk-line">
                    <dt>
                      {g.n} × {t.map.categories[cat]}
                    </dt>
                    <dd className="bk-num">{formatINR(g.paise)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="bk-pay">
              <div className="bk-total">
                <span>{t.seats.total}</span>
                <b aria-live="polite">
                  <CountUp paise={total} className="bk-num" />
                </b>
              </div>
              {cta}
            </div>
            <p className="bk-note">{t.seats.feesLater}</p>
          </aside>
        </main>

        <div className="bk-dock" data-stage-ui inert={!!sat}>
          <div className="bk-info">
            <div className="bk-seats-line">
              {seats.length ? (
                <>
                  <b className="bk-num">{seats.map((s) => s.label).join(", ")}</b>
                  <HoldTimer expiresAt={expiresAt} aria={t.heldAria} />
                </>
              ) : (
                t.seats.pick
              )}
            </div>
            <CountUp paise={total} className="bk-sum bk-num" />
          </div>
          {cta}
        </div>

        {sat && live && (
          <SitView
            map={live.map}
            seatId={sat}
            t={t.map}
            onMove={setSitting}
            onToggle={live.toggle}
            onStand={stand}
          />
        )}
      </Stage>

      <Dialog open={warn} onClose={() => setWarn(false)} title={t.seats.strandedTitle}>
        <p>{fmt(t.seats.strandedBody, { seats: stranded.join(", ") })}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => setWarn(false)}>
            {t.seats.strandedFix}
          </Button>
          <Button variant="ghost" className="flex-1" onClick={() => go(true)}>
            {t.seats.strandedContinue}
          </Button>
        </div>
      </Dialog>
    </Spill>
  );
}
