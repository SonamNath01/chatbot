"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import { spring } from "@/lib/motion";
import type { SeatCategory, SeatMapSeat } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";
import { SeatMap } from "@/components/seat-map";
import {
  Button,
  Dialog,
  FrameCounter,
  Odometer,
  ReelTimer,
  toast,
  useStillCut,
} from "@/components/ui";
import { PAPER_VARS, showDate, showTime, type ShowInfo } from "./format";
import { Perforation } from "./perforation";

export function ShowHeading({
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
  return (
    <>
      <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] py-4">
        <Link
          href={backHref}
          className="group inline-flex min-h-11 items-center gap-2 text-sm text-[var(--fg-3)] transition-colors hover:text-[var(--fg)]"
        >
          <svg
            viewBox="0 0 16 16"
            className="size-3.5 transition-transform group-hover:-translate-x-0.5"
            aria-hidden
          >
            <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          {step === 2 ? t.changeShow : t.steps[step - 2]}
        </Link>
        <FrameCounter step={step} total={4} labels={t.steps} />
      </div>
      <div className="pt-8 md:pt-10">
        <p className="micro text-[var(--fg-3)]">
          {[show.cinema.name, show.screen, show.format.toUpperCase()]
            .filter((x, i, a) => a.findIndex((y) => y.toUpperCase() === x.toUpperCase()) === i)
            .join(" · ")}
        </p>
        <h1 className="font-display text-display-m mt-3">{show.film.title}</h1>
        <p className="tabular mt-3 font-mono text-sm text-[var(--fg-2)]">
          {showDate(show.startsAt, locale)} · {showTime(show.startsAt)} · {show.language} ·{" "}
          {show.film.certificate}
        </p>
      </div>
    </>
  );
}

const reelOnPaper = "[&_.micro]:text-ink-3";

export function SeatPicker({
  show,
  locale,
  t,
}: {
  show: ShowInfo;
  locale: Locale;
  t: BookingMessages;
}) {
  const router = useRouter();
  const still = useStillCut();
  const [seats, setSeats] = useState<SeatMapSeat[]>([]);
  const [stranded, setStranded] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [mapKey, setMapKey] = useState(0);
  const [warn, setWarn] = useState(false);
  const [going, setGoing] = useState(false);
  const checkoutHref = `/${locale}/book/${show.id}/checkout`;

  const total = seats.reduce((s, x) => s + x.pricePaise, 0);
  const groups = Object.entries(
    seats.reduce<Record<string, { n: number; paise: number }>>((m, s) => {
      const g = (m[s.category] ??= { n: 0, paise: 0 });
      g.n++;
      g.paise += s.pricePaise;
      return m;
    }, {}),
  ) as [SeatCategory, { n: number; paise: number }][];

  const onSelection = useCallback(
    (sel: SeatMapSeat[], info: { stranded: string[] }) => {
      setSeats([...sel].sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number));
      setStranded(info.stranded);
      if (sel.length) router.prefetch(checkoutHref);
    },
    [router, checkoutHref],
  );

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

  const seatChips = (
    <ul className="flex flex-wrap gap-1.5" aria-label={t.seats.yourSeats}>
      <AnimatePresence initial={false}>
        {seats.map((s) => (
          <motion.li
            key={s.id}
            layout={!still}
            initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.6, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={still ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            transition={still ? { duration: 0.12 } : spring.seat}
            className="bg-exit tabular rounded-xs px-2 py-1 font-mono text-[13px] font-semibold text-white"
          >
            {s.label}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );

  const cta = (
    <Button
      variant="accent"
      size="lg"
      magnetic
      className="disabled:bg-paper-3 disabled:text-ink-3 w-full disabled:opacity-100"
      disabled={!seats.length}
      state={going ? "loading" : "idle"}
      onClick={() => go()}
    >
      {t.seats.continue}
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
        <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </Button>
  );

  return (
    <main id="main" className="mx-auto max-w-[1440px] px-5 pb-36 md:px-16 lg:pb-20">
      <ShowHeading
        show={show}
        locale={locale}
        t={t}
        step={2}
        backHref={`/${locale}/movies/${show.film.slug}`}
      />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-16">
        <section aria-label={t.seats.title}>
          <div className="mb-4 flex min-h-12 items-center justify-between gap-4 lg:hidden">
            <h2 className="micro text-[var(--fg-3)]">{t.seats.title}</h2>
            <ReelTimer expiresAt={expiresAt} label={t.heldFor} />
          </div>
          <SeatMap
            key={mapKey}
            showId={show.id}
            labels={t.map}
            onSelectionChange={onSelection}
            onHeld={setExpiresAt}
          />
          <p className="micro mt-6 text-[var(--fg-3)]">
            <span className="lg:hidden">{t.seats.touchHint}</span>
            <span className="hidden lg:inline">{t.seats.keyboardHint}</span>
          </p>
        </section>

        <aside className="hidden lg:block">
          <div style={PAPER_VARS} className="bg-paper text-ink shadow-float sticky top-8">
            <div className="p-6">
              <div className="flex min-h-10 items-start justify-between gap-4">
                <p className="micro text-ink-3 pt-1">{t.seats.yourSeats}</p>
                <ReelTimer
                  expiresAt={expiresAt}
                  onExpire={onExpire}
                  label={t.heldFor}
                  className={reelOnPaper}
                />
              </div>
              <div className="mt-3 min-h-12">
                {seats.length ? seatChips : <p className="text-ink-3 text-sm">{t.seats.empty}</p>}
              </div>
              {groups.length > 0 && (
                <dl className="tabular mt-5 flex flex-col gap-1.5 font-mono text-sm">
                  {groups.map(([cat, g]) => (
                    <div key={cat} className="flex justify-between gap-3">
                      <dt className="text-ink-2">
                        {g.n} × {t.map.categories[cat]}
                      </dt>
                      <dd>{formatINR(g.paise)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <Perforation />
            <div className="p-6">
              <div className="flex items-end justify-between gap-4">
                <p className="micro text-ink-3">{t.seats.total}</p>
                <Odometer
                  value={total}
                  format={(v) => formatINR(v)}
                  className="font-mono text-[2rem] leading-none font-medium tracking-tight"
                />
              </div>
              <p className="micro text-ink-3 mt-2 text-right">{t.seats.feesLater}</p>
              <div className="mt-6">{cta}</div>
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
            <p className="micro text-ink-3 truncate">
              {seats.length ? seats.map((s) => s.label).join(" ") : t.seats.yourSeats}
            </p>
            <Odometer
              value={total}
              format={(v) => formatINR(v)}
              className="mt-1 block font-mono text-2xl leading-none font-medium"
            />
          </div>
          <div className="w-[44%] max-w-56">{cta}</div>
        </div>
      </div>

      <Dialog open={warn} onClose={() => setWarn(false)} title={t.seats.strandedTitle}>
        <div style={PAPER_VARS}>
          <p className="text-ink-2">{fmt(t.seats.strandedBody, { seats: stranded.join(", ") })}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button variant="accent" className="flex-1" onClick={() => setWarn(false)}>
              {t.seats.strandedFix}
            </Button>
            <Button variant="outline" className="flex-1" onClick={() => go(true)}>
              {t.seats.strandedContinue}
            </Button>
          </div>
        </div>
      </Dialog>
    </main>
  );
}
