"use client";

import { ask } from "@/components/site/ask-button";
import type { ChatCard } from "@/lib/types";
import type { Locale } from "@/lib/i18n/config";
import type { ChatMessages } from "@/messages/chat";
import { CardView } from "./cards";
import { ChatCtx } from "./context";
import type { ChatController } from "./use-chat";
import "./chat.css";

const chat = {
  messages: [],
  busy: false,
  send: async (i) => ask(i.display ?? i.message),
} as Partial<ChatController> as ChatController;

/** A real piece of Maxi outside the panel. `still` shows it without letting anyone press it. */
export function Piece({
  t,
  locale,
  asks,
  say,
  cards,
  still,
}: {
  t: ChatMessages;
  locale: Locale;
  asks?: string[];
  say?: string;
  cards?: ChatCard[];
  still?: boolean;
}) {
  return (
    <ChatCtx.Provider value={{ t, locale, chat, reduced: true, live: true }}>
      <div
        className="ivl-ui overflow-hidden rounded-[4px] bg-[radial-gradient(420px_300px_at_0_40%,rgb(243_182_91/0.13),transparent)_#12110e] p-[22px]"
        inert={still}
      >
        <ul className="c-msgs">
          {asks?.map((a) => (
            <li key={a} className="c-msg me">
              {a}
            </li>
          ))}
          {say || cards ? (
            <li className="c-msg" data-last="">
              {say ? <p className="c-text">{say}</p> : null}
              {cards ? (
                <div className="c-cards">
                  {cards.map((c, i) => (
                    <CardView key={i} card={c} />
                  ))}
                </div>
              ) : null}
            </li>
          ) : null}
        </ul>
      </div>
    </ChatCtx.Provider>
  );
}
