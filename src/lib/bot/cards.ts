import "server-only";
import { getShow, toCardCinema, toCardFilm, toCardShow, type Showtime } from "@/lib/catalog";
import { getBookingView, type BookingView } from "@/lib/booking/lookup";
import { ticketQrDataUrl } from "@/lib/booking/tickets";
import { fmtIST } from "@/lib/time";
import type { CardCinema, CardFilm, CardShow, ChatCard, Language } from "@/lib/types";
import { localeOf } from "./language";

const DATE_LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" } as const;

/** "Sat 20 Dec, 9:30 pm" in the user's locale (IST). */
export function whenLabel(startsAt: Date | string, language: Language) {
  const d = new Date(startsAt);
  const loc = DATE_LOCALE[localeOf(language)];
  const day = new Intl.DateTimeFormat(loc, { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(d);
  return `${day}, ${fmtIST(d, "h:mm a")}`;
}

export const timeLabel = (startsAt: Date | string) => fmtIST(startsAt, "h:mm a");

export interface ShowBundle {
  film: CardFilm;
  cinema: CardCinema;
  show: CardShow;
  raw: NonNullable<Awaited<ReturnType<typeof getShow>>>;
}

export async function showBundle(showId: string, language: Language = "en"): Promise<ShowBundle | null> {
  const s = await getShow(showId);
  if (!s) return null;
  const st: Showtime =
    s.showtime ??
    ({
      id: s.show.id,
      startsAt: s.show.startsAt,
      format: s.show.format,
      language: s.show.language,
      screenName: s.screen.name,
      occupancy: 0,
      minPricePaise: 0,
      soldOut: false,
    } as Showtime);
  return { film: toCardFilm(s.film), cinema: toCardCinema(s.cinema, localeOf(language)), show: toCardShow(st, s.cinema.name), raw: s };
}

export function bookingCard(v: BookingView): ChatCard {
  return {
    kind: "booking",
    bookingId: v.id,
    code: v.code,
    film: v.film,
    show: v.show,
    cinema: v.cinema,
    seats: v.seats.map((s) => s.label),
    status: v.status,
    totalPaise: v.totalPaise,
    refund: v.refund ? { amountPaise: v.refund.amountPaise, status: v.refund.status } : null,
  };
}

export async function ticketCard(bookingId: string): Promise<ChatCard | null> {
  const v = await getBookingView(bookingId);
  if (!v) return null;
  return {
    kind: "ticket",
    bookingId: v.id,
    code: v.code,
    serial: v.serial,
    film: v.film,
    show: v.show,
    cinema: v.cinema,
    seats: v.seats.map((s) => s.label),
    qrDataUrl: await ticketQrDataUrl(v.id, v.code),
    totalPaise: v.totalPaise,
    status: v.status,
  };
}
