"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink, Field } from "@/components/ui";
import type { Locale } from "@/lib/i18n/config";
import type { CardCinema, CardFilm, CardShow } from "@/lib/types";
import type { ChatMessages } from "@/messages/chat";
import { dayLabel, fill, time12 } from "./format";
import { Maxi } from "./mascot";

type Option = { film: CardFilm; show: CardShow; cinema: CardCinema; votes: number };
export type PollData = {
  id: string;
  closed: boolean;
  options: Option[];
  winner: string | null;
  myVote: string | null;
};
export type PlanData = {
  id: string;
  host: string | null;
  film: CardFilm;
  show: CardShow;
  cinema: CardCinema;
  seats: { label: string; state: "held" | "booked" | "released" }[];
  heldUntil: string | null;
  expired: boolean;
  joins: string[];
  joined: boolean;
};

const post = async <T,>(url: string, body: object): Promise<T | null> => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  return r?.ok ? ((await r.json()) as T) : null;
};

function Poster({ film }: { film: CardFilm }) {
  return (
    <div className="bg-bg-2 relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-[14px] sm:w-24">
      <Image
        src={film.posterUrl}
        alt=""
        fill
        sizes="96px"
        className="object-cover"
        unoptimized={!film.posterUrl.startsWith("https://image.tmdb.org/")}
      />
    </div>
  );
}

const when = (s: CardShow, locale: Locale) =>
  `${dayLabel(s.startsAt, locale)}, ${time12(s.startsAt)}`;

export function PollView({
  initial,
  t,
  locale,
}: {
  initial: PollData;
  t: ChatMessages;
  locale: Locale;
}) {
  const [poll, setPoll] = useState(initial);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const total = poll.options.reduce((n, o) => n + o.votes, 0);
  const f = t.friends;
  return (
    <div className="mx-auto grid max-w-[640px] gap-6 pt-8 pb-24">
      <header className="flex items-center gap-4">
        <Maxi mood="wave" size={64} />
        <div>
          <h1 className="font-display text-[clamp(28px,4vw,44px)] leading-tight">{f.pollTitle}</h1>
          <p className="text-fg-2 mt-1">{poll.closed ? f.closed : f.pollSub}</p>
        </div>
      </header>
      {poll.closed ? null : (
        <Field
          label={f.yourName}
          value={name}
          maxLength={40}
          autoComplete="given-name"
          onChange={(e) => setName(e.target.value)}
        />
      )}
      <ul className="grid gap-3" aria-live="polite">
        {poll.options.map((o) => {
          const mine = poll.myVote === o.show.id;
          const lead = poll.winner === o.show.id;
          const share = total ? o.votes / total : 0;
          return (
            <li
              key={o.show.id}
              className="bg-bg-1 rim relative overflow-hidden rounded-[22px] p-4"
              data-mine={mine ? "" : undefined}
            >
              <span
                aria-hidden
                className="bg-amber/12 absolute inset-y-0 left-0 transition-[width] duration-700"
                style={{ width: `${share * 100}%` }}
              />
              <div className="relative flex gap-4">
                <Poster film={o.film} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-[18px] leading-snug font-[680]">{o.film.title}</h2>
                    {lead ? (
                      <span className="bg-amber text-amber-ink shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-[640]">
                        {f.leading}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-fg-2 text-[14.5px]">{when(o.show, locale)}</p>
                  <p className="text-fg-3 text-[13.5px]">
                    {o.cinema.name} · {o.show.format.toUpperCase()} · {o.show.language}
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                    <span className="text-[14px] font-[620] tabular-nums">
                      {o.votes === 1 ? f.oneVote : fill(f.votes, { n: o.votes })}
                    </span>
                    {poll.closed ? null : (
                      <Button
                        size="sm"
                        variant={mine ? "primary" : "outline"}
                        state={busy === o.show.id ? "loading" : "idle"}
                        aria-pressed={mine}
                        onClick={async () => {
                          setBusy(o.show.id);
                          setError(false);
                          const next = await post<PollData>(`/api/chat/polls/${poll.id}/vote`, {
                            showId: o.show.id,
                            name: name.trim() || undefined,
                          });
                          setBusy(null);
                          if (next) setPoll(next);
                          else setError(true);
                        }}
                      >
                        {mine ? f.voted : f.vote}
                      </Button>
                    )}
                    {lead ? (
                      <ButtonLink href={`/${locale}/book/${o.show.id}`} size="sm" variant="accent">
                        {f.bookWinner}
                      </ButtonLink>
                    ) : null}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-coral">
          {t.errorGeneric}
        </p>
      ) : null}
      <Link
        href={`/${locale}`}
        className="text-fg-2 hover:text-fg text-[14.5px] underline underline-offset-4"
      >
        {f.makeYourOwn}
      </Link>
    </div>
  );
}

const SEAT_TONE = { held: "text-amber", booked: "text-sage", released: "text-fg-3 line-through" };

export function PlanView({
  initial,
  t,
  locale,
}: {
  initial: PlanData;
  t: ChatMessages;
  locale: Locale;
}) {
  const [plan, setPlan] = useState(initial);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const f = t.friends;
  return (
    <div className="mx-auto grid max-w-[640px] gap-6 pt-8 pb-24">
      <header className="flex items-center gap-4">
        <Maxi mood="happy" size={64} />
        <h1 className="font-display text-[clamp(28px,4vw,44px)] leading-tight">
          {plan.host ? fill(f.planTitle, { host: plan.host }) : f.planTitleAnon}
        </h1>
      </header>
      <section className="bg-bg-1 rim flex gap-4 rounded-[22px] p-4">
        <Poster film={plan.film} />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-[20px] leading-snug font-[700]">{plan.film.title}</h2>
          <p className="text-fg-2">{when(plan.show, locale)}</p>
          <p className="text-fg-3 text-[14px]">
            {plan.cinema.name} · {plan.show.screenName} · {plan.show.format.toUpperCase()}
          </p>
          <p className="text-fg-3 mt-2 text-[13.5px]">{f.held}</p>
          <ul className="flex flex-wrap gap-2">
            {plan.seats.map((s) => (
              <li
                key={s.label}
                className={`bg-fg/8 rounded-full px-3 py-1 text-[14px] font-[640] ${SEAT_TONE[s.state]}`}
              >
                {s.label}
                <span className="sr-only">
                  {s.state === "booked" ? f.booked : s.state === "released" ? f.released : ""}
                </span>
              </li>
            ))}
          </ul>
          {plan.heldUntil ? (
            <p className="text-fg-3 text-[13px]">
              {fill(f.heldUntil, { time: time12(plan.heldUntil) })}
            </p>
          ) : null}
        </div>
      </section>
      <section className="grid gap-3">
        <h2 className="text-[17px] font-[680]">{f.whosIn}</h2>
        {plan.joins.length ? (
          <ul className="flex flex-wrap gap-2" aria-live="polite">
            {plan.joins.map((n, i) => (
              <li
                key={`${n}-${i}`}
                className="bg-sage/15 text-sage rounded-full px-3 py-1 text-[14px] font-[620]"
              >
                {n}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-3">{f.nobody}</p>
        )}
        {plan.expired ? null : plan.joined ? (
          <p className="text-sage font-[620]" role="status">
            {f.joined}
          </p>
        ) : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setBusy(true);
              setError(false);
              const next = await post<PlanData>(`/api/chat/plans/${plan.id}/join`, {
                name: name.trim(),
              });
              setBusy(false);
              if (next) setPlan(next);
              else setError(true);
            }}
          >
            <Field
              label={f.name}
              value={name}
              required
              maxLength={40}
              autoComplete="given-name"
              className="min-w-[200px] flex-1"
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" state={busy ? "loading" : "idle"}>
              {f.imIn}
            </Button>
          </form>
        )}
        {error ? (
          <p role="alert" className="text-coral">
            {t.errorGeneric}
          </p>
        ) : null}
      </section>
      {plan.expired ? null : (
        <ButtonLink href={`/${locale}/book/${plan.show.id}`} variant="outline">
          {f.pickNear}
        </ButtonLink>
      )}
    </div>
  );
}
