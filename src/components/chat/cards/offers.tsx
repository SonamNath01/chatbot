"use client";

import { CARD_TERMS } from "@/messages/chat/terms";
import { useChatCtx } from "../context";
import { fill } from "../format";

type Offer = { code: string; title: string; description: string; kind: string };

export function OffersCard({ offers }: { offers: Offer[] }) {
  const { t, chat, live, locale } = useChatCtx();
  const use = fill(t.useCode, { code: "" }).trim();
  return (
    <ul className="c-offers" aria-label={t.offers}>
      {offers.map((o) => (
        <li key={o.code} className="c-offer">
          <div>
            <span className="kind">
              {CARD_TERMS[locale]?.offerKinds[o.kind] ?? o.kind.replace(/_/g, " ")}
            </span>
            <h4>{o.title}</h4>
            <p>{o.description}</p>
          </div>
          <button
            type="button"
            disabled={!live || chat.busy}
            aria-label={fill(t.useCode, { code: o.code })}
            onClick={() =>
              chat.send({
                message: `Apply ${o.code}`,
                display: fill(t.useCode, { code: o.code }),
                action: { type: "apply_offer", payload: { code: o.code } },
              })
            }
          >
            {o.code}
            {use ? <span>{use}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
