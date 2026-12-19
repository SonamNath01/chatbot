"use client";

import { useChatCtx } from "../context";
import { fill } from "../format";
import { Copy } from "./primitives";

type Offer = { code: string; title: string; description: string; kind: string };

const TINTS = ["var(--c-tungsten)", "var(--c-sage)", "var(--c-coral)", "#e8dcc8"];

export function OffersCard({ offers }: { offers: Offer[] }) {
  const { t, chat, live } = useChatCtx();
  const use = fill(t.useCode, { code: "" }).trim();
  return (
    <ul className="c-rail" aria-label={t.offers}>
      {offers.map((o, i) => (
        <li key={o.code}>
          <div className="c-offer" style={{ ["--c" as string]: TINTS[i % TINTS.length] }}>
            <span className="kind capitalize">{o.kind.replace(/_/g, " ")}</span>
            <h4>{o.title}</h4>
            <p>{o.description}</p>
            <Copy value={o.code} label={fill(t.mx.copyWhat, { what: t.mx.code })} />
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
