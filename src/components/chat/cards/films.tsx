"use client";

import type { CardFilm } from "@/lib/types";
import { CARD_TERMS } from "@/messages/chat/terms";
import { useChatCtx } from "../context";
import { fill } from "../format";
import { StarIcon } from "../icons";
import { Art } from "./primitives";

const runtime = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

export function FilmsCard({ films }: { films: CardFilm[] }) {
  const { t, chat, live, locale } = useChatCtx();
  return (
    <ul className="c-rail" aria-label="Films">
      {films.map((f) => (
        <li key={f.id}>
          <article className="c-film">
            <div className="art">
              <Art src={f.backdropUrl ?? f.posterUrl} sizes="380px" alt={`${f.title} poster`} />
              <h4>{f.title}</h4>
            </div>
            <div className="body">
              <span>
                <span>
                  {f.rating ? (
                    <>
                      <b>
                        <StarIcon />
                        {(f.rating / 10).toFixed(1)}
                      </b>
                      {" · "}
                    </>
                  ) : null}
                  {f.certificate} · {runtime(f.runtimeMin)}
                </span>
                <span>
                  {(f.genres.length ? f.genres : f.languages)
                    .slice(0, 2)
                    .map((g) => CARD_TERMS[locale]?.genres[g] ?? g)
                    .join(", ")}
                </span>
              </span>
              <button
                type="button"
                className="c-mini"
                disabled={!live || chat.busy}
                onClick={() =>
                  chat.send({
                    message: fill("Book {title}", { title: f.title }),
                    display: `${t.book}: ${f.title}`,
                    action: { type: "select_film", payload: { filmId: f.id, slug: f.slug } },
                  })
                }
              >
                {t.book}
              </button>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}
