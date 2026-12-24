"use client";

import { useState } from "react";
import type { CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";
import { Art, buzz } from "./primitives";
import { ShareLink } from "./share";

const vars = (v: Record<string, number>) =>
  Object.fromEntries(Object.entries(v).map(([k, n]) => [`--${k}`, n])) as React.CSSProperties;

type Group = { cinema: CardCinema; date: string; shows: CardShow[]; film?: CardFilm };

const HOUR = 3_600_000;
const IST = 5.5 * HOUR;
/** Hours since midnight in India on the show's own day; past-midnight shows run on past 24. */
const hourOf = (iso: string, day: string) =>
  (new Date(iso).getTime() + IST - Date.parse(`${day}T00:00:00Z`)) / HOUR;
const hourLabel = (h: number) =>
  time12(new Date(Date.UTC(2026, 0, 1) - IST + h * HOUR).toISOString()).replace(":00", "");

/** Packs overlapping shows into lanes, so nothing on the axis hides anything else. */
export function lanes<T extends { at: number; len: number }>(shows: T[]): T[][] {
  const out: T[][] = [];
  for (const s of [...shows].sort((a, b) => a.at - b.at)) {
    const lane = out.find((l) => l[l.length - 1].at + l[l.length - 1].len <= s.at);
    if (lane) lane.push(s);
    else out.push([s]);
  }
  return out;
}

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
  const rows = shown.map((g) => ({
    g,
    shows: g.shows.map((s) => ({
      s,
      at: hourOf(s.startsAt, g.date),
      len: Math.max(2, ((film ?? g.film)?.runtimeMin ?? 120) / 60),
    })),
  }));
  const all = rows.flatMap((r) => r.shows);
  const from = Math.floor(Math.min(...all.map((x) => x.at), 24) / 2) * 2;
  const to = Math.ceil(Math.max(...all.map((x) => x.at + x.len), from + 8) + 0.5);
  const [openedAt] = useState(() => new Date().toISOString());
  const now = hourOf(openedAt, shown[0]?.date ?? dates[0]);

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

  const chip = ({ s, at, len }: (typeof all)[number], g: Group) => {
    const fast = !s.soldOut && s.occupancy >= 0.8;
    const title = (film ?? g.film)?.title;
    const inPoll = poll.includes(s.id);
    return (
      <button
        key={s.id}
        type="button"
        className="c-time"
        style={vars({ at: at - from, len })}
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
        <span>
          {s.format.toUpperCase()} · {s.language}
        </span>
        <span>{s.soldOut ? t.housefull : `${inr(s.minPricePaise)} · ${s.screenName}`}</span>
        {s.soldOut ? null : (
          <i className={fast ? "low" : undefined} style={vars({ full: s.occupancy })} aria-hidden />
        )}
      </button>
    );
  };

  return (
    <div>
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
      <div className="c-axis" tabIndex={-1}>
        <div className="run" style={vars({ span: to - from })}>
          <div className="hours" aria-hidden>
            {Array.from({ length: Math.ceil((to - from) / 2) }, (_, i) => (
              <span key={i} style={vars({ at: i * 2 })}>
                {hourLabel(from + i * 2)}
              </span>
            ))}
          </div>
          <div className="ticks" aria-hidden />
          {now > from && now < to ? (
            <div className="now" style={vars({ at: now - from })} aria-hidden />
          ) : null}
          {rows.map(({ g, shows }) => (
            <section key={`${g.cinema.id}-${g.date}-${g.film?.id}`}>
              <div className="place">
                {g.film ? (
                  <span className="still">
                    <Art src={g.film.backdropUrl ?? g.film.posterUrl} sizes="80px" />
                  </span>
                ) : null}
                <span>
                  <b>{g.film?.title ?? g.cinema.name}</b>
                  <small>
                    {g.film ? `${g.cinema.name} · ` : ""}
                    {dayLabel(g.shows[0]?.startsAt ?? g.date, locale)}
                  </small>
                </span>
              </div>
              {lanes(shows).map((lane, i) => (
                <div key={i} className="lane">
                  {lane.map((x) => chip(x, g))}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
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
          <button type="button" className="c-link" onClick={() => setPolling(true)}>
            {t.mx.pollMake}
          </button>
        )
      ) : null}
    </div>
  );
}
