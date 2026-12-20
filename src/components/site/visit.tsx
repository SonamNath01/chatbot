"use client";
import { useActionState, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { time12 } from "@/lib/catalog/format";
import { haversineKm, leaveBy, travelMinutes } from "@/lib/catalog/geo";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { postReview, raiseCinemaAlert, type FormState } from "./actions";
import { Icon } from "./icons";

type T = SiteMessages["more"]["visit"];

/**
 * "Leave now" nudge from the browser's location. Travel time is estimated from distance
 * (geo.ts `travelMinutes`); a live traffic API would replace that one call.
 */
export function LeaveNow({
  cinema,
  startsAt,
  t,
  locate,
}: {
  cinema: { lat: number; lng: number };
  startsAt: string;
  t: T;
  locate: string;
}) {
  const [km, setKm] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "locating" | "denied">("idle");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(i);
  }, []);
  const at = km == null ? null : leaveBy(new Date(startsAt), km);
  const late = at && at.getTime() <= now;
  return (
    <div>
      {at ? (
        <div aria-live="polite">
          <p
            className={cn(
              "text-[clamp(26px,3vw,40px)] leading-none font-[800] tracking-[-0.03em] [font-stretch:120%]",
              late ? "text-coral" : "text-amber",
            )}
          >
            {late ? t.leaveNow : fmt(t.leaveBy, { time: time12(at) })}
          </p>
          <p className="text-fg-2 mt-2 text-[15px]">
            {fmt(t.drive, {
              min: travelMinutes(km!),
              km: km! < 10 ? km!.toFixed(1) : Math.round(km!),
            })}
          </p>
          <p className="text-fg-3 mt-1 text-[13px]">{t.estimate}</p>
        </div>
      ) : (
        <>
          <p className="text-fg-2 text-[15px]">{t.leaveLead}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            state={state === "locating" ? "loading" : "idle"}
            onClick={() => {
              if (!navigator.geolocation) return setState("denied");
              setState("locating");
              navigator.geolocation.getCurrentPosition(
                (p) =>
                  setKm(haversineKm({ lat: p.coords.latitude, lng: p.coords.longitude }, cinema)),
                () => setState("denied"),
                { maximumAge: 300_000, timeout: 10_000 },
              );
            }}
          >
            <Icon name="pin" className="size-[18px]" />
            {locate}
          </Button>
          {state === "denied" && (
            <p role="status" className="text-fg-3 mt-2 text-[14px]">
              {t.estimate}
            </p>
          )}
        </>
      )}
    </div>
  );
}

const KINDS = ["ac", "sound", "picture", "usher", "other"] as const;

/** The "leave now" card on the ticket page, linking to the full visit hub. */
export function TicketLeave({
  bookingId,
  query,
  cinema,
  startsAt,
  locale,
  t,
}: {
  bookingId: string;
  query: string;
  cinema: { lat: number; lng: number };
  startsAt: string;
  locale: Locale;
  t: T & { locate: string };
}) {
  return (
    <section
      aria-labelledby="leave-h"
      className="bg-bg-1 rim mt-8 rounded-[22px] p-[clamp(18px,2.4vw,28px)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="leave-h" className="text-[18px] font-[680]">
          {t.leave}
        </h2>
        <a
          href={`/${locale}/help/visit/${bookingId}${query}`}
          className="text-amber inline-flex items-center gap-1.5 text-[14.5px] font-[600] hover:underline"
        >
          {t.plan}
          <Icon name="arrow" className="size-4 rtl:rotate-180" />
        </a>
      </div>
      <div className="mt-4">
        <LeaveNow cinema={cinema} startsAt={startsAt} t={t} locate={t.locate} />
      </div>
    </section>
  );
}

export function SeatHelp({
  bookingId,
  token,
  seats,
  t,
}: {
  bookingId: string;
  token: string | null;
  seats: string;
  t: T;
}) {
  const [s, action, pending] = useActionState<FormState, FormData>(raiseCinemaAlert, {
    status: "idle",
  });
  const [kind, setKind] = useState<(typeof KINDS)[number]>("usher");
  const id = useId();
  if (s.status === "done")
    return (
      <p role="status" className="text-sage text-[16px] font-[600]">
        {fmt(t.sent, { seats })}
      </p>
    );
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="token" value={token ?? ""} />
      <input type="hidden" name="kind" value={kind} />
      <div role="radiogroup" aria-label={t.help} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              "min-h-14 rounded-[16px] px-4 py-3 text-start text-[15px] font-[600] transition-[background-color,color,transform] active:scale-[0.97]",
              kind === k ? "bg-fg text-bg" : "bg-fg/6 rim hover:bg-fg/12",
            )}
          >
            {t.kinds[k]}
          </button>
        ))}
      </div>
      <label htmlFor={`${id}-n`} className="text-fg-2 text-[14px] font-[560]">
        {t.note}
      </label>
      <textarea
        id={`${id}-n`}
        name="note"
        maxLength={300}
        rows={2}
        className="bg-fg/6 rim -mt-2 rounded-[14px] p-3.5 text-[16px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-fg)]"
      />
      {(s.status === "error" || s.status === "invalid") && (
        <p role="alert" className="text-coral text-[14px]">
          {s.status === "invalid" ? t.helpClosed : t.error}
        </p>
      )}
      <Button
        type="submit"
        variant="accent"
        state={pending ? "loading" : "idle"}
        className="justify-self-start"
      >
        {t.send}
      </Button>
    </form>
  );
}

export function ReviewForm({
  bookingId,
  token,
  locale,
  t,
}: {
  bookingId: string;
  token: string | null;
  locale: Locale;
  t: T;
}) {
  const [s, action, pending] = useActionState<FormState, FormData>(postReview, { status: "idle" });
  const [rating, setRating] = useState(0);
  const id = useId();
  if (s.status === "done")
    return (
      <p role="status" className="text-sage text-[16px] font-[600]">
        {t.reviewDone}
      </p>
    );
  const dup = s.fields?.includes("duplicate");
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="token" value={token ?? ""} />
      <input type="hidden" name="language" value={locale} />
      <fieldset>
        <legend className="sr-only">{t.review}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="group cursor-pointer">
              <input
                type="radio"
                name="rating"
                value={n}
                className="peer sr-only"
                onChange={() => setRating(n)}
                required
              />
              <span className="sr-only">{fmt(t.stars, { n })}</span>
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className={cn(
                  "size-11 rounded-full p-1 transition-[color,transform] duration-200 group-active:scale-90 peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--color-fg)]",
                  n <= rating ? "text-amber" : "text-fg/20 group-hover:text-fg/40",
                )}
              >
                <path
                  d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z"
                  fill="currentColor"
                />
              </svg>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${id}-b`} className="text-fg-2 text-[14px] font-[560]">
        {t.reviewBody}
      </label>
      <textarea
        id={`${id}-b`}
        name="body"
        maxLength={600}
        rows={3}
        className="bg-fg/6 rim -mt-2 rounded-[14px] p-3.5 text-[16px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-fg)]"
      />
      <label htmlFor={`${id}-n`} className="text-fg-2 text-[14px] font-[560]">
        {t.reviewName}
      </label>
      <input
        id={`${id}-n`}
        name="name"
        maxLength={40}
        autoComplete="given-name"
        className="bg-fg/6 rim -mt-2 h-12 rounded-[14px] px-3.5 text-[16px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-fg)]"
      />
      {s.status !== "idle" && (
        <p role="alert" className="text-coral text-[14px]">
          {dup ? t.reviewDup : s.fields?.includes("rating") ? t.pickStars : t.error}
        </p>
      )}
      <Button
        type="submit"
        state={pending ? "loading" : "idle"}
        disabled={!rating}
        className="justify-self-start"
      >
        {t.post}
      </Button>
    </form>
  );
}
