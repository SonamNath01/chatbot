"use client";

import { useState } from "react";
import type { CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";

type Group = { cinema: CardCinema; date: string; shows: CardShow[]; film?: CardFilm };

const tone = (o: number) => (o >= 0.8 ? "low" : o >= 0.5 ? "hot" : "ok");

export function ShowtimesCard({ film, groups }: { film: CardFilm | null; groups: Group[] }) {
  const { t, chat, live, locale } = useChatCtx();
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="c-card">
      {groups.map((g) => (
        <section key={`${g.cinema.id}-${g.date}`} className="c-group">
          <div className="c-group-h">
            <b>{g.film ? g.film.title : g.cinema.name}</b>
            <span className="shrink-0">{dayLabel(g.shows[0]?.startsAt ?? g.date, locale)}</span>
          </div>
          {g.film ? <p className="c-sub -mt-1.5 mb-2">{g.cinema.name}</p> : null}
          <div className="c-times">
            {g.shows.map((s) => {
              const fast = !s.soldOut && s.occupancy >= 0.8;
              const title = (film ?? g.film)?.title;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="c-time"
                  data-sold={s.soldOut ? "" : undefined}
                  data-picked={picked === s.id ? "" : undefined}
                  disabled={!live || s.soldOut || chat.busy}
                  onClick={() => {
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
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
