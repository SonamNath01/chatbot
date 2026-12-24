"use client";

import { useState } from "react";
import type { CardFilm } from "@/lib/types";
import { CARD_TERMS } from "@/messages/chat/terms";
import { useChatCtx } from "../context";
import { StarIcon } from "../icons";
import { Art } from "./primitives";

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

export function FilmsCard({ films }: { films: CardFilm[] }) {
  const { t, chat, live } = useChatCtx();
  const [on, setOn] = useState(films[0]);
  if (!on) return null;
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
              onClick={() => setOn(f)}
              onFocus={() => setOn(f)}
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
            <button
              type="button"
              className="c-mini"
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
          </li>
        ))}
      </ul>
    </div>
  );
}
