"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Button, ButtonLink, Field } from "@/components/ui";
import { SeatGlyph } from "@/components/ui/seat-glyph";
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

const idle = () => () => {};
/** False until the page can answer a tap; pressing earlier would reload it and lose the name. */
const useReady = () =>
  useSyncExternalStore(
    idle,
    () => true,
    () => false,
  );

const post = async <T,>(url: string, body: object): Promise<T | null> => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  return r?.ok ? ((await r.json()) as T) : null;
};

function Still({ film, children }: { film: CardFilm; children?: React.ReactNode }) {
  const src = film.backdropUrl ?? film.posterUrl;
  return (
    <div className="bg-bg-2 relative aspect-[2.39] overflow-hidden rounded-[4px]">
      <Image
        src={src}
        alt=""
        fill
        sizes="(max-width: 700px) 100vw, 680px"
        className="object-cover object-[50%_25%]"
        unoptimized={!src.startsWith("https://image.tmdb.org/")}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
      <h2 className="font-display absolute inset-x-5 bottom-4 text-[clamp(22px,3.4vw,34px)] leading-[1.08] text-white">
        {film.title}
      </h2>
      {children}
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
  const ready = useReady();
  const f = t.friends;
  return (
    <div className="mx-auto grid max-w-[680px] gap-8 pt-10 pb-28">
      <header className="flex items-center gap-5">
        <Maxi mood="wave" size={72} />
        <div>
          <h1 className="font-display unsqueeze text-[clamp(30px,5vw,52px)] leading-[1.05]">
            {f.pollTitle}
          </h1>
          <p className="text-fg-2 mt-2">{poll.closed ? f.closed : f.pollSub}</p>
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
      <ul data-ask-clear className="grid gap-12" aria-live="polite">
        {poll.options.map((o) => {
          const mine = poll.myVote === o.show.id;
          const lead = poll.winner === o.show.id;
          return (
            <li key={o.show.id} data-mine={mine ? "" : undefined}>
              <Still film={o.film}>
                {lead ? (
                  <span className="bg-amber text-amber-ink absolute top-0 left-5 rounded-b-[4px] px-3 pt-2 pb-1.5 text-[14px] font-[640]">
                    {f.leading}
                  </span>
                ) : null}
              </Still>
              <div className="mt-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                <div>
                  <p className="text-[17px] font-[640]">{when(o.show, locale)}</p>
                  <p className="text-fg-2 mt-0.5 text-[15px]">
                    {o.cinema.name} · {o.show.format.toUpperCase()} · {o.show.language}
                  </p>
                  <p className="mt-3 flex flex-wrap items-center gap-1 text-[15px]">
                    {Array.from({ length: Math.min(o.votes, 10) }, (_, i) => (
                      <SeatGlyph key={i} lit />
                    ))}
                    <span className={o.votes ? "ms-1.5" : "text-fg-3"}>
                      {o.votes === 1 ? f.oneVote : fill(f.votes, { n: o.votes })}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {poll.closed ? null : (
                    <Button
                      variant={mine ? "primary" : "outline"}
                      state={busy === o.show.id ? "loading" : "idle"}
                      aria-pressed={mine}
                      disabled={!ready}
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
                    <ButtonLink href={`/${locale}/book/${o.show.id}`} variant="accent">
                      {f.bookWinner}
                    </ButtonLink>
                  ) : null}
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

const SEAT_TONE = { held: "text-amber", booked: "text-sage", released: "text-fg-3 opacity-50" };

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const ready = useReady();
  const f = t.friends;
  return (
    <div className="mx-auto grid max-w-[680px] gap-10 pt-10 pb-28">
      <header className="flex items-center gap-5">
        <Maxi mood="happy" size={72} />
        <h1 className="font-display unsqueeze text-[clamp(30px,5vw,52px)] leading-[1.05]">
          {plan.host ? fill(f.planTitle, { host: plan.host }) : f.planTitleAnon}
        </h1>
      </header>
      <section>
        <Still film={plan.film} />
        <p className="mt-4 text-[19px] font-[660]">{when(plan.show, locale)}</p>
        <p className="text-fg-2 mt-0.5">
          {plan.cinema.name} · {plan.show.screenName}
          {plan.show.format.toLowerCase() !== plan.show.screenName.toLowerCase() &&
            ` · ${plan.show.format.toUpperCase()}`}
        </p>
        <p className="text-fg-2 mt-7 text-[15px]">
          {f.held}
          {plan.heldUntil ? ` · ${fill(f.heldUntil, { time: time12(plan.heldUntil) })}` : null}
        </p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-4">
          {plan.seats.map((s) => (
            <li key={s.label} className="grid justify-items-center gap-1 text-[17px] font-[680]">
              <SeatGlyph className={`size-11 ${SEAT_TONE[s.state]}`} />
              <span className={s.state === "released" ? "text-fg-3 line-through" : undefined}>
                {s.label}
              </span>
              <span className="sr-only">
                {s.state === "booked" ? f.booked : s.state === "released" ? f.released : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section data-ask-clear className="border-line grid gap-4 border-t pt-7">
        <h2 className="text-[20px] font-[680]">{f.whosIn}</h2>
        {plan.joins.length ? (
          <ul className="flex flex-wrap gap-x-7 gap-y-3" aria-live="polite">
            {plan.joins.map((n, i) => (
              <li key={`${n}-${i}`} className="flex items-center gap-2 text-[17px] font-[620]">
                <SeatGlyph lit />
                {n}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-2">{f.nobody}</p>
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
              const name = String(new FormData(e.currentTarget).get("name")).trim();
              if (!name) return;
              setBusy(true);
              setError(false);
              const next = await post<PlanData>(`/api/chat/plans/${plan.id}/join`, {
                name,
              });
              setBusy(false);
              if (next) setPlan(next);
              else setError(true);
            }}
          >
            <Field
              label={f.name}
              name="name"
              required
              maxLength={40}
              autoComplete="given-name"
              className="min-w-[200px] flex-1"
            />
            <Button type="submit" disabled={!ready} state={busy ? "loading" : "idle"}>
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
