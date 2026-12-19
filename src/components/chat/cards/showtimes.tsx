"use client";

import { useState } from "react";
import type { CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";
import { Art, buzz } from "./primitives";
import { ShareLink } from "./share";

type Group = { cinema: CardCinema; date: string; shows: CardShow[]; film?: CardFilm };

const tone = (o: number) => (o >= 0.8 ? "low" : o >= 0.5 ? "hot" : "ok");

export function ShowtimesCard({ film, groups }: { film: CardFilm | null; groups: Group[] }) {
  const { t, chat, live, locale } = useChatCtx();
  const [picked, setPicked] = useState<string | null>(null);
  const dates = [...new Set(groups.map((g) => g.date))];
  const [day, setDay] = useState(dates[0]);
  const [polling, setPolling] = useState(false);
  const [poll, setPoll] = useState<string[]>([]);
  const [pollUrl, setPollUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const shown = groups.filter((g) => dates.length < 2 || g.date === day);
  const carousel = shown.some((g) => g.film);

  const createPoll = async () => {
    setCreating(true);
    const res = await fetch("/api/chat/polls", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ showIds: poll }),
    }).catch(() => null);
    setCreating(false);
    if (res?.ok) {
      const { id } = (await res.json()) as { id: string };
      setPollUrl(`${location.origin}/${locale}/poll/${id}`);
    }
  };

  const chip = (s: CardShow, g: Group) => {
    const fast = !s.soldOut && s.occupancy >= 0.8;
    const title = (film ?? g.film)?.title;
    const inPoll = poll.includes(s.id);
    return (
      <button
        key={s.id}
        type="button"
        className="c-time"
        data-sold={s.soldOut ? "" : undefined}
        data-picked={(polling ? inPoll : picked === s.id) ? "" : undefined}
        aria-pressed={polling ? inPoll : undefined}
        disabled={
          polling ? s.soldOut || (!inPoll && poll.length >= 3) : !live || s.soldOut || chat.busy
        }
        onClick={() => {
          buzz();
          if (polling) return setPoll((p) => (inPoll ? p.filter((x) => x !== s.id) : [...p, s.id]));
          setPicked(s.id);
          chat.send({
            message: `${time12(s.startsAt)} at ${g.cinema.name}`,
            display: `${title ? `${title}, ` : ""}${time12(s.startsAt)} · ${g.cinema.name}`,
            action: { type: "select_show", payload: { showId: s.id } },
          });
        }}
        aria-label={`${time12(s.startsAt)}, ${s.format.toUpperCase()}, ${s.language}, ${s.soldOut ? t.housefull : fill(t.from, { price: inr(s.minPricePaise) })}${fast ? `, ${t.fastFilling}` : ""}`}
      >
        <b>{time12(s.startsAt)}</b>
        <span>{s.soldOut ? t.housefull : s.screenName}</span>
        <span>
          {s.format.toUpperCase()} · {s.language}
        </span>
        <i
          className={tone(s.occupancy)}
          style={{ ["--full" as string]: Math.max(0.04, s.occupancy) }}
          aria-hidden
        />
      </button>
    );
  };

  return (
    <div className="c-card">
      {dates.length > 1 ? (
        <div className="c-days" role="tablist" aria-label={t.seeShows}>
          {dates.map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={d === day}
              onClick={() => {
                buzz();
                setDay(d);
              }}
            >
              {dayLabel(groups.find((g) => g.date === d)?.shows[0]?.startsAt ?? d, locale)}
            </button>
          ))}
        </div>
      ) : null}
      {carousel ? (
        <ul className="c-rail c-carousel" aria-label={t.seeShows}>
          {shown.map((g) => (
            <li key={`${g.cinema.id}-${g.date}-${g.film?.id}`}>
              <article className="c-reel">
                {g.film ? (
                  <div className="art">
                    <Art src={g.film.posterUrl} sizes="120px" alt={`${g.film.title} poster`} />
                  </div>
                ) : null}
                <div className="min-w-0">
                  <h4 className="c-title">{g.film?.title ?? g.cinema.name}</h4>
                  <p className="c-sub">
                    {g.cinema.name} · {dayLabel(g.shows[0]?.startsAt ?? g.date, locale)}
                  </p>
                  <div className="c-times">{g.shows.map((s) => chip(s, g))}</div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        shown.map((g) => (
          <section key={`${g.cinema.id}-${g.date}`} className="c-group">
            <div className="c-group-h">
              <b>{g.cinema.name}</b>
              <span className="shrink-0">{dayLabel(g.shows[0]?.startsAt ?? g.date, locale)}</span>
            </div>
            <div className="c-times">{g.shows.map((s) => chip(s, g))}</div>
          </section>
        ))
      )}
      {live ? (
        pollUrl ? (
          <ShareLink url={pollUrl} text={fill(t.mx.pollWa, { url: pollUrl })} />
        ) : polling ? (
          <div className="c-pollbar">
            <p>{t.mx.pollPick}</p>
            <div className="c-row-btns">
              <button
                type="button"
                className="c-ghost"
                onClick={() => {
                  setPolling(false);
                  setPoll([]);
                }}
              >
                {t.cancel}
              </button>
              <button
                type="button"
                className="c-mini"
                disabled={poll.length < 2 || creating}
                onClick={createPoll}
              >
                {t.mx.pollCreate}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="c-link mt-3" onClick={() => setPolling(true)}>
            {t.mx.pollMake}
          </button>
        )
      ) : null}
    </div>
  );
}
