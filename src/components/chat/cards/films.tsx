"use client";

import { useState } from "react";
import type { CardFilm, ChatCard } from "@/lib/types";
import { CARD_TERMS, filmTerms } from "@/messages/chat/terms";
import { useChatCtx } from "../context";
import { shortPlace } from "../flow";
import { dayLabel, fill, inr, shortDate, time12 } from "../format";
import { StarIcon } from "../icons";
import { Art, buzz } from "./primitives";

const runtime = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

/** A film on the screen: wide still, title in the picture. */
export function ScreenPic({ film: f }: { film: CardFilm }) {
  const { locale } = useChatCtx();
  return (
    <div className="c-screenpic">
      <div className="art" key={f.id}>
        <Art src={f.backdropUrl ?? f.posterUrl} sizes="(min-width: 1024px) 760px, 100vw" />
      </div>
      <div className="cap">
        <h4>{f.title}</h4>
        <p>
          {f.rating ? (
            <b>
              <StarIcon />
              {(f.rating / 10).toFixed(1)}
            </b>
          ) : null}
          <span>{f.certificate}</span>
          <span>{runtime(f.runtimeMin)}</span>
          <span>
            {(f.genres.length ? f.genres : f.languages)
              .slice(0, 2)
              .map((g) => CARD_TERMS[locale]?.genres[g] ?? g)
              .join(", ")}
          </span>
        </p>
      </div>
    </div>
  );
}

/** The next shows of a film. A tap goes straight to seats. */
export function Times({ film, max = 4 }: { film: CardFilm; max?: number }) {
  const { t, chat, live, locale } = useChatCtx();
  const times = film.times?.slice(0, max);
  if (!times?.length) return null;
  const today = dayLabel(new Date().toISOString(), locale);
  return (
    <ul className="c-next" aria-label={`${film.title}, ${t.seeShows}`}>
      {times.map((s) => {
        const day = dayLabel(s.startsAt, locale);
        const time = time12(s.startsAt);
        return (
          <li key={s.id}>
            <button
              type="button"
              disabled={!live || s.soldOut || chat.busy}
              aria-label={`${film.title}, ${day} ${time}, ${s.cinemaName}, ${s.soldOut ? t.housefull : fill(t.from, { price: inr(s.minPricePaise) })}`}
              onClick={() => {
                buzz();
                chat.send({
                  message: `/show ${s.id}`,
                  display: `${film.title}, ${time} · ${s.cinemaName}`,
                });
              }}
            >
              <b>{time}</b>
              <span>
                {day === today ? "" : `${day}, `}
                {shortPlace(s.cinemaName)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function BookFilm({ film: f, big }: { film: CardFilm; big?: boolean }) {
  const { t, chat, live } = useChatCtx();
  return (
    <button
      type="button"
      className={big ? "c-btn" : "c-mini"}
      disabled={!live || chat.busy}
      onClick={() =>
        chat.send({
          message: `Book ${f.title}`,
          display: `${t.book}: ${f.title}`,
          action: { type: "select_film", payload: { filmId: f.id, slug: f.slug } },
        })
      }
    >
      {t.book}
    </button>
  );
}

export function FilmInfoCard(p: Extract<ChatCard, { kind: "film_info" }>) {
  const { t, live, locale } = useChatCtx();
  const words = filmTerms(locale);
  const [more, setMore] = useState(false);
  const long = p.synopsis.length > 190;
  return (
    <div className="c-film">
      <ScreenPic film={p.film} />
      {p.releaseDate ? (
        <p className="soon">
          {fill(words.releases, { date: shortDate(`${p.releaseDate}T06:30:00Z`, locale) })}
        </p>
      ) : null}
      <Times film={p.film} />
      <p className="plot" data-clamp={long && !more ? "" : undefined}>
        {p.synopsis}
      </p>
      {long && !more ? (
        <button type="button" className="c-link" onClick={() => setMore(true)}>
          {t.showMore}
        </button>
      ) : null}
      {p.cast.length ? (
        <p className="cast">{fill(words.cast, { names: p.cast.join(", ") })}</p>
      ) : null}
      <div className="c-row-btns">
        {live && p.film.times?.length ? <BookFilm film={p.film} big /> : null}
        {p.trailerUrl ? (
          <a className="c-ghost" href={p.trailerUrl} target="_blank" rel="noreferrer">
            {words.trailer}
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function FilmsCard({ films }: { films: CardFilm[] }) {
  const { live } = useChatCtx();
  const [on, setOn] = useState(films[0]);
  const [picked, setPicked] = useState(films[0]);
  if (!on) return null;
  if (films.length === 1)
    return (
      <div className="c-film">
        <ScreenPic film={on} />
        <Times film={on} />
        {live ? (
          <div className="c-row-btns">
            <BookFilm film={on} big />
          </div>
        ) : null}
      </div>
    );
  const pick = (f: CardFilm) => {
    setOn(f);
    setPicked(f);
  };
  return (
    <div className="c-films">
      <div className="spill" aria-hidden>
        <Art src={on.backdropUrl ?? on.posterUrl} sizes="120px" />
      </div>
      <ScreenPic film={on} />
      <ul aria-label="Films">
        {films.map((f) => (
          <li key={f.id} onPointerEnter={(e) => e.pointerType === "mouse" && setOn(f)}>
            <button
              type="button"
              className="pick"
              aria-pressed={f.id === on.id}
              onClick={() => pick(f)}
              onFocus={() => pick(f)}
            >
              <span className="still">
                <Art src={f.backdropUrl ?? f.posterUrl} sizes="100px" />
              </span>
              <span>
                <b>{f.title}</b>
                <small>
                  {f.certificate} · {runtime(f.runtimeMin)}
                </small>
              </span>
            </button>
            <BookFilm film={f} />
            {f.id === picked.id && live ? <Times film={f} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
