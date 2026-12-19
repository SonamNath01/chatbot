"use client";

import type { CardCinema, CardFilm, CardShow } from "@/lib/types";
import { useChatCtx } from "../context";
import { dayLabel, fill, inr, time12 } from "../format";
import { CardShell } from "./primitives";

type Group = { cinema: CardCinema; date: string; shows: CardShow[] };

export function ShowtimesCard({ film, groups }: { film: CardFilm | null; groups: Group[] }) {
  const { t, chat, live, locale } = useChatCtx();
  return (
    <CardShell label={<><span>{film ? film.title : t.seeShows}</span><span>{t.seeShows}</span></>}>
      <div className="divide-y divide-rule">
        {groups.map((g) => (
          <div key={`${g.cinema.id}-${g.date}`} className="px-3.5 py-3">
            <p className="text-[13px] font-medium">{g.cinema.name}</p>
            <p className="micro mt-0.5 text-ink-3">{dayLabel(g.shows[0]?.startsAt ?? g.date, locale)}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {g.shows.map((s) => {
                const fast = !s.soldOut && s.occupancy >= 0.8;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!live || s.soldOut || chat.busy}
                    onClick={() =>
                      chat.send({
                        message: `${time12(s.startsAt)} at ${g.cinema.name}`,
                        display: `${film?.title ? `${film.title}, ` : ""}${time12(s.startsAt)} · ${g.cinema.name}`,
                        action: { type: "select_show", payload: { showId: s.id } },
                      })
                    }
                    aria-label={`${time12(s.startsAt)}, ${s.format.toUpperCase()}, ${s.language}, ${s.soldOut ? t.housefull : fill(t.from, { price: inr(s.minPricePaise) })}${fast ? `, ${t.fastFilling}` : ""}`}
                    className={`group relative min-w-[76px] overflow-hidden rounded-xs border px-2.5 pt-1.5 pb-2 text-left transition-colors ${s.soldOut ? "border-rule text-ink-3 line-through" : "border-rule-strong hover:border-ink"} disabled:cursor-not-allowed`}
                  >
                    <span className="block font-mono text-[14px] tabular">{time12(s.startsAt)}</span>
                    <span className="micro block text-[10px] text-ink-3">{s.soldOut ? t.housefull : `${s.format.toUpperCase()} · ${s.language.slice(0, 3)}`}</span>
                    <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-paper-3" aria-hidden>
                      <span className={`block h-full ${fast ? "animate-fast-fill bg-caution" : s.soldOut ? "bg-ink-3" : "bg-ink"}`} style={{ width: `${Math.round(Math.max(0.04, s.occupancy) * 100)}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </CardShell>
  );
}
