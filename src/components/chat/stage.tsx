"use client";

import { CardView } from "./cards";
import { ScreenPic } from "./cards/films";
import { ChatCtx, useChatCtx } from "./context";
import { Maxi, type Mood } from "./mascot";
import type { UiMessage } from "./types";

/** The big side of the expanded view: the film, hall, order or ticket Maxi is showing right now. */
export function Stage({ m, mood }: { m?: UiMessage; mood: Mood }) {
  const ctx = useChatCtx();
  if (!m)
    return (
      <div className="c-stage">
        <div className="rest">
          <Maxi mood={mood} size={220} />
          <p>{ctx.t.tagline}</p>
        </div>
      </div>
    );
  const live = ctx.chat.messages.findLast((x) => x.role !== "user")?.id === m.id;
  const shows = m.cards.find((c) => c.kind === "showtimes");
  return (
    <ChatCtx.Provider value={{ ...ctx, live }}>
      <div className="c-stage" key={m.key ?? m.id}>
        <div className="c-cards">
          {shows?.film ? <ScreenPic film={shows.film} /> : null}
          {m.cards.map((c, i) => (
            <CardView key={i} card={c} />
          ))}
        </div>
      </div>
    </ChatCtx.Provider>
  );
}
