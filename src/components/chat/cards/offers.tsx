"use client";

import { CARD_TERMS } from "@/messages/chat/terms";
import { useChatCtx } from "../context";
import { fill } from "../format";

type Offer = { code: string; title: string; description: string; kind: string };

const TINTS = ["var(--c-tungsten)", "var(--c-sage)", "var(--c-coral)", "#e8dcc8"];

export function OffersCard({ offers }: { offers: Offer[] }) {
  const { t, chat, live, locale } = useChatCtx();
  const use = fill(t.useCode, { code: "" }).trim();
  return (
    <ul className="c-rail" aria-label={t.offers}>
      {offers.map((o, i) => (
        <li key={o.code}>
          <div className="c-offer" style={{ ["--c" as string]: TINTS[i % TINTS.length] }}>
            <span className="kind capitalize">
              {CARD_TERMS[locale]?.offerKinds[o.kind] ?? o.kind.replace(/_/g, " ")}
            </span>
            <h4>{o.title}</h4>
            <p>{o.description}</p>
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
          </div>
        </li>
      ))}
    </ul>
  );
}
