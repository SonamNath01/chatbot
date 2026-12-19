import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { BookingStatus, CardCinema, CardFilm, CardShow, PriceBreakdown } from "@/lib/types";
import { rateLimit } from "@/lib/http";
import { normalisePhone } from "./checkout";
import { backdropUrl, posterUrl } from "@/lib/catalog/urls";

export interface BookingView {
  id: string;
  code: string;
  serial: string;
  status: BookingStatus;
  channel: string;
  language: string;
  contact: { phone: string | null; email: string | null; name: string | null };
  film: CardFilm & { backdropUrl: string };
  cinema: CardCinema & { phone: string };
  show: CardShow & { endsAt: string };
  seats: { label: string; category: string; pricePaise: number }[];
  breakdown: PriceBreakdown;
  totalPaise: number;
  fnb: { itemId: string; qty: number; unitPaise: number }[];
  payment: {
    provider: string;
    status: string;
    providerPaymentId: string | null;
    method: string | null;
    paymentLinkUrl: string | null;
    orderId: string;
  } | null;
  refund: {
    amountPaise: number;
    percent: number;
    status: string;
    timeline: { at: string; status: string; note?: string }[];
    reason: string;
  } | null;
  createdAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  checkedInAt: string | null;
  expiresAt: string | null;
}

export async function getBookingView(bookingId: string): Promise<BookingView | null> {
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!b) return null;
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, b.showId) });
  if (!show) return null;
  const [film, cinema, screen, payment, refund] = await Promise.all([
    db.query.films.findFirst({ where: eq(schema.films.id, show.filmId) }),
    db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, show.cinemaId) }),
    db.query.screens.findFirst({ where: eq(schema.screens.id, show.screenId) }),
    db.query.payments.findFirst({
      where: eq(schema.payments.bookingId, b.id),
      orderBy: desc(schema.payments.createdAt),
    }),
    db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, b.id) }),
  ]);
  const city = cinema
    ? await db.query.cities.findFirst({ where: eq(schema.cities.id, cinema.cityId) })
    : null;
  const langs = film
    ? await db.select().from(schema.filmLanguages).where(eq(schema.filmLanguages.filmId, film.id))
    : [];
  if (!film || !cinema || !screen) return null;
  return {
    id: b.id,
    code: b.code,
    serial: b.serial,
    status: b.status,
    channel: b.channel,
    language: b.language,
    contact: { phone: b.contactPhone, email: b.contactEmail, name: b.contactName },
    film: {
      id: film.id,
      slug: film.slug,
      title: film.title,
      posterUrl: posterUrl(film),
      backdropUrl: backdropUrl(film),
      certificate: film.certificate,
      runtimeMin: film.runtimeMin,
      languages: langs.map((l) => l.language),
      genres: film.genres,
    },
    cinema: {
      id: cinema.id,
      slug: cinema.slug,
      name: cinema.name,
      city: city?.name.en ?? "",
      address: cinema.address,
      lat: Number(cinema.lat),
      lng: Number(cinema.lng),
      phone: cinema.phone,
    },
    show: {
      id: show.id,
      startsAt: show.startsAt.toISOString(),
      endsAt: show.endsAt.toISOString(),
      format: show.format,
      language: show.language,
      screenName: screen.name,
      cinemaName: cinema.name,
      occupancy: 0,
      minPricePaise: 0,
      soldOut: false,
    },
    seats: b.breakdown.seats.map((s) => ({
      label: s.label,
      category: s.category,
      pricePaise: s.pricePaise,
    })),
    breakdown: b.breakdown,
    totalPaise: b.totalPaise,
    fnb: b.fnb,
    payment: payment
      ? {
          provider: payment.provider,
          status: payment.status,
          providerPaymentId: payment.providerPaymentId,
          method: payment.method,
          paymentLinkUrl: payment.paymentLinkUrl,
          orderId: payment.providerOrderId,
        }
      : null,
    refund: refund
      ? {
          amountPaise: refund.amountPaise,
          percent: refund.percent,
          status: refund.status,
          timeline: refund.timeline,
          reason: refund.reason,
        }
      : null,
    createdAt: b.createdAt.toISOString(),
    paidAt: b.paidAt?.toISOString() ?? null,
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    checkedInAt: b.checkedInAt?.toISOString() ?? null,
    expiresAt: b.expiresAt?.toISOString() ?? null,
  };
}

/**
 * Booking look-up for guests: the code AND the matching phone (or email) must both match.
 * Throttled per code and per contact, so rotating IPs, sessions or chats can't brute-force either half.
 */
export async function findBookingByCodeAndContact(code: string, contact: string) {
  const c = code.trim().toUpperCase().replace(/\s+/g, "");
  const phone = normalisePhone(contact);
  const email = contact.includes("@") ? contact.trim().toLowerCase() : null;
  if (!phone && !email) return null;
  await rateLimit("lookup-code", 10, 600, c);
  await rateLimit("lookup-contact", 10, 600, phone ?? email!);
  const b = await db.query.bookings.findFirst({
    where: and(
      eq(schema.bookings.code, c),
      phone ? eq(schema.bookings.contactPhone, phone) : eq(schema.bookings.contactEmail, email!),
    ),
  });
  return b ?? null;
}

export async function listBookingsForContact(args: {
  userId?: string | null;
  phone?: string | null;
  email?: string | null;
}) {
  const phone = normalisePhone(args.phone);
  const conds = [
    args.userId ? sql`${schema.bookings.userId} = ${args.userId}` : null,
    phone ? sql`${schema.bookings.contactPhone} = ${phone}` : null,
    args.email ? sql`${schema.bookings.contactEmail} = ${args.email.toLowerCase()}` : null,
  ].filter(Boolean);
  if (!conds.length) return [];
  return db
    .select({
      id: schema.bookings.id,
      code: schema.bookings.code,
      status: schema.bookings.status,
      createdAt: schema.bookings.createdAt,
    })
    .from(schema.bookings)
    .where(
      and(
        sql`(${sql.join(conds as never[], sql` or `)})`,
        sql`${schema.bookings.status} in ('paid','cancelled','refunded','checked_in')`,
      ),
    )
    .orderBy(desc(schema.bookings.createdAt))
    .limit(50);
}
