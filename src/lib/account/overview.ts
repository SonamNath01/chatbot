import "server-only";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getBookingView, type BookingView } from "@/lib/booking/lookup";
import { quoteBookingCancellation } from "@/lib/booking/refunds";
import { signBookingAccess } from "@/lib/booking/tickets";
import { pushConfigured } from "@/lib/notify/push";
import { myBookingIds } from "./bookings";
import { getAccountSettings } from "./config";
import { paperlessThisYear } from "./diary";
import { balances, passFilmsLeft } from "./ledger";
import { ensureProfile, getConsents } from "./profile";
import { appleWalletReady, googleWalletReady } from "./wallet-pass";

export const maskPhone = (phone: string) => `${phone.slice(0, 3)} ••••• ${phone.slice(-5)}`;

export type MyBooking = Pick<
  BookingView,
  "id" | "code" | "status" | "film" | "cinema" | "show" | "seats" | "totalPaise"
> & {
  token: string;
  refund: { refundPaise: number; policyText: string } | null;
};

export type AgainShow = { id: string; startsAt: string; filmId: string; cinemaId: string };

/** Everything the My Max page shows for one verified number. */
export async function myMax(phone: string) {
  const settings = await getAccountSettings();
  const [profile, consents, bal, filmsLeft, paperless, ids, cinemas] = await Promise.all([
    ensureProfile(phone),
    getConsents(phone),
    balances(phone),
    passFilmsLeft(phone, settings),
    paperlessThisYear(phone),
    myBookingIds(phone),
    db
      .select({ id: schema.cinemas.id, name: schema.cinemas.name })
      .from(schema.cinemas)
      .orderBy(asc(schema.cinemas.name)),
  ]);
  const views = (await Promise.all(ids.slice(0, 20).map(getBookingView))).filter(
    (v): v is BookingView => !!v,
  );
  const now = Date.now();
  const quotes = await Promise.all(
    views.map((v) =>
      v.status === "paid" && new Date(v.show.startsAt).getTime() > now
        ? quoteBookingCancellation(v.id).catch(() => null)
        : null,
    ),
  );
  const bookings: MyBooking[] = views.map((v, i) => ({
    id: v.id,
    code: v.code,
    status: v.status,
    film: v.film,
    cinema: v.cinema,
    show: v.show,
    seats: v.seats,
    totalPaise: v.totalPaise,
    token: signBookingAccess(v.id),
    refund: quotes[i]?.allowed
      ? { refundPaise: quotes[i]!.refundPaise, policyText: quotes[i]!.policyText }
      : null,
  }));
  const past = bookings.filter((b) => new Date(b.show.endsAt).getTime() <= now);
  const again = past.length
    ? await db
        .select({
          id: schema.shows.id,
          startsAt: schema.shows.startsAt,
          filmId: schema.shows.filmId,
          cinemaId: schema.shows.cinemaId,
        })
        .from(schema.shows)
        .where(
          and(
            inArray(schema.shows.filmId, [...new Set(past.map((b) => b.film.id))]),
            eq(schema.shows.status, "scheduled"),
            gt(schema.shows.startsAt, new Date(now + 20 * 60_000)),
          ),
        )
        .orderBy(asc(schema.shows.startsAt))
        .limit(60)
    : [];
  const { push, ...rest } = profile;
  return {
    phone: maskPhone(phone),
    profile: { ...rest, consents, phone: maskPhone(phone), pushDevices: push.length },
    points: bal.points,
    walletPaise: bal.walletPaise,
    filmsLeft,
    paperless,
    settings: { club: settings.club, pass: settings.pass },
    upcoming: bookings.filter((b) => new Date(b.show.endsAt).getTime() > now),
    past,
    again: again.map((s) => ({ ...s, startsAt: s.startsAt.toISOString() })) as AgainShow[],
    cinemas,
    wallet: { google: googleWalletReady(), apple: appleWalletReady() },
    push: pushConfigured(),
  };
}

export type MyMaxData = Awaited<ReturnType<typeof myMax>>;
