"use client";

import { lazy, Suspense } from "react";
import type { ChatCard } from "@/lib/types";
import { ArrowIcon } from "../icons";
import { BookingCard } from "./booking";
import { CinemasCard } from "./cinemas";
import { ConfirmCard } from "./confirm";
import { FilmInfoCard, FilmsCard } from "./films";
import { HandoffCard } from "./handoff";
import { OffersCard } from "./offers";
import { OrderSummaryCard } from "./order";
import { PricesCard } from "./prices";
import { RefundQuoteCard } from "./refund";
import { SeatPreviewCard } from "./seat-preview";
import { ShowtimesCard } from "./showtimes";
import { TicketCard } from "./ticket";

const PaymentCard = lazy(() => import("./payment").then((m) => ({ default: m.PaymentCard })));
const ComplaintCard = lazy(() =>
  import("@/components/care/chat-cards").then((m) => ({ default: m.ChatComplaintCard })),
);
const ConsentCard = lazy(() =>
  import("@/components/care/chat-cards").then((m) => ({ default: m.ChatConsentCard })),
);

export function CardView({ card }: { card: ChatCard }) {
  switch (card.kind) {
    case "films":
      return <FilmsCard films={card.films} />;
    case "film_info":
      return <FilmInfoCard {...card} />;
    case "prices":
      return <PricesCard rows={card.rows} />;
    case "links":
      return (
        <ul className="c-links">
          {card.links.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="c-action">
                {l.label}
                <ArrowIcon />
              </a>
            </li>
          ))}
        </ul>
      );
    case "showtimes":
      return <ShowtimesCard film={card.film} groups={card.groups} />;
    case "cinemas":
      return <CinemasCard cinemas={card.cinemas} />;
    case "seat_map":
      return (
        <SeatPreviewCard
          showId={card.showId}
          show={card.show}
          film={card.film}
          suggested={card.suggested}
          count={card.count}
        />
      );
    case "order_summary":
      return <OrderSummaryCard {...card} />;
    case "payment":
      return (
        <Suspense fallback={<div className="c-card c-skel h-40" />}>
          <PaymentCard {...card} />
        </Suspense>
      );
    case "ticket":
      return <TicketCard {...card} />;
    case "refund_quote":
      return <RefundQuoteCard bookingId={card.bookingId} code={card.code} quote={card.quote} />;
    case "booking":
      return <BookingCard {...card} />;
    case "offers":
      return <OffersCard offers={card.offers} />;
    case "handoff":
      return <HandoffCard status={card.status} staffName={card.staffName} />;
    case "confirm":
      return <ConfirmCard action={card.action} bookingId={card.bookingId} prompt={card.prompt} />;
    case "faq":
      return (
        <ul className="c-faq">
          {card.items.map((f) => (
            <li key={f.q}>
              <details>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
                {f.isl ? (
                  <video
                    className="c-faq-isl"
                    src={f.isl}
                    controls
                    preload="none"
                    aria-label={`Indian Sign Language: ${f.q}`}
                  />
                ) : null}
              </details>
            </li>
          ))}
        </ul>
      );
    case "complaint":
      return (
        <Suspense fallback={<div className="c-card c-skel h-48" />}>
          <ComplaintCard card={card} />
        </Suspense>
      );
    case "consent":
      return (
        <Suspense fallback={<div className="c-card c-skel h-48" />}>
          <ConsentCard card={card} />
        </Suspense>
      );
    default:
      return null;
  }
}
