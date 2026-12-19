"use client";

import { useChatCtx } from "../context";
import { fill } from "../format";

type Offer = { code: string; title: string; description: string; kind: string };

export function OffersCard({ offers }: { offers: Offer[] }) {
  const { t, chat, live } = useChatCtx();
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      <ul className="flex snap-x snap-mandatory gap-3" aria-label={t.offers}>
        {offers.map((o) => (
          <li key={o.code} className="relative flex w-[232px] shrink-0 snap-start flex-col border border-rule bg-paper">
            <div className="h-2 sprockets bg-ink" aria-hidden />
            <div className="flex flex-1 flex-col px-3.5 pt-3 pb-3.5">
              <p className="micro text-exit">{o.kind}</p>
              <p className="mt-1.5 font-display text-[19px] leading-tight">{o.title}</p>
              <p className="mt-1.5 flex-1 text-[12.5px] leading-snug text-ink-2">{o.description}</p>
              <button
                type="button"
                disabled={!live || chat.busy}
                onClick={() => chat.send({ message: `Apply ${o.code}`, display: fill(t.useCode, { code: o.code }), action: { type: "apply_offer", payload: { code: o.code } } })}
                className="mt-3 flex h-9 items-center justify-between rounded-xs border border-dashed border-ink px-3 font-mono text-[13px] tracking-wide hover:bg-paper-2 disabled:opacity-45"
              >
                <span>{o.code}</span>
                <span className="micro">{fill(t.useCode, { code: "" }).trim()}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
