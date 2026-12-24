"use client";

import { SeatGlyph } from "@/components/ui/seat-glyph";
import type { ChatCard } from "@/lib/types";
import { filmTerms } from "@/messages/chat/terms";
import { useChatCtx } from "../context";
import { inr } from "../format";

type Rows = Extract<ChatCard, { kind: "prices" }>["rows"];

export function PricesCard({ rows }: { rows: Rows }) {
  const { t, locale } = useChatCtx();
  const words = filmTerms(locale);
  const places = [...new Set(rows.map((r) => r.place))];
  const seats = [...new Set(rows.map((r) => r.category))];
  const seat = (c: Rows[number]["category"]) => (
    <>
      <span data-cat={c}>
        <SeatGlyph />
      </span>
      {words.seat[c]}
    </>
  );
  const price = (place: string, category: string) => {
    const r = rows.find((x) => x.place === place && x.category === category);
    if (!r) return "–";
    const from = inr(r.fromPaise);
    return r.toPaise > r.fromPaise ? `${from}–${inr(r.toPaise).slice(1)}` : from;
  };
  if (places.length === 1)
    return (
      <table className="c-prices" data-one>
        <caption>{places[0]}</caption>
        <tbody>
          {seats.map((c) => (
            <tr key={c}>
              <th scope="row">{seat(c)}</th>
              <td>{price(places[0], c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  return (
    <table className="c-prices">
      <caption className="sr-only">{words.perSeat}</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">{t.mx.slip.place}</span>
          </th>
          {seats.map((c) => (
            <th key={c} scope="col">
              {seat(c)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {places.map((p) => (
          <tr key={p}>
            <th scope="row">{p}</th>
            {seats.map((c) => (
              <td key={c}>{price(p, c)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
