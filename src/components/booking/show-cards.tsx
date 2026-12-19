import Image from "next/image";
import Link from "next/link";
import { fmt, type Locale } from "@/lib/i18n";
import type { ShowCard } from "@/lib/booking/events";
import type { BookingMessages } from "@/messages/booking";
import { inr, showDate, showTime } from "./format";

/** A grid of bookable shows, used for live events and last-minute deals. */
export function ShowCards({
  cards,
  locale,
  t,
}: {
  cards: ShowCard[];
  locale: Locale;
  t: BookingMessages;
}) {
  const x = t.extra;
  return (
    <ul className="bk-cards">
      {cards.map((c) => (
        <li key={c.showId}>
          <Link href={`/${locale}/book/${c.showId}`} className="bk-showcard">
            <div className="bk-poster">
              <Image
                src={c.poster}
                alt=""
                fill
                sizes="72px"
                unoptimized={!c.poster.startsWith("https://image.tmdb.org/")}
              />
            </div>
            <div className="min-w-0 flex-1">
              {c.kind && <span className="bk-badge">{x.eventKinds[c.kind] ?? x.live}</span>}
              <h3>{c.filmTitle}</h3>
              <p className="bk-num">
                {showDate(c.startsAt, locale)} · {showTime(c.startsAt)}
              </p>
              <p>
                {c.cinema} · {c.screen}
              </p>
              <p className="bk-showcard-foot">
                <span className="bk-num">{fmt(x.seatsLeft, { n: c.seatsLeft })}</span>
                {c.fromPaise > 0 && (
                  <b className="bk-num">
                    {fmt(x.from, { price: inr(c.fromPaise) })}
                    {c.percent > 0 && <span className="bk-badge ml-2">−{c.percent}%</span>}
                  </b>
                )}
              </p>
            </div>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}
