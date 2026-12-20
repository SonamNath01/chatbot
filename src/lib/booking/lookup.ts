import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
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
  show: CardShow & { endsAt: string; status: string; event: string | null };
  seats: { seatId: string; label: string; category: string; pricePaise: number }[];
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
    reference: string | null;
  } | null;
  changes: {
    kind: "partial_cancel" | "change" | "goodwill";
    seatsOut: string[];
    seatsIn: string[];
    feePaise: number;
    chargePaise: number;
    refundPaise: number;
    refundStatus: string;
    reference: string | null;
    at: string;
  }[];
  extras: {
    payMode: string;
    fnbPickup: string | null;
    business: { company: string; gstin: string } | null;
  };
  orders: {
    id: string;
    kind: string;
    label: string | null;
    amountPaise: number;
    status: string;
    payload: Record<string, unknown>;
  }[];
  /** Web and WhatsApp tickets use the express entry lane. */
  express: boolean;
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
  const [film, cinema, screen, payment, refund, seatRows, changes, extras, orders, event] =
    await Promise.all([
      db.query.films.findFirst({ where: eq(schema.films.id, show.filmId) }),
      db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, show.cinemaId) }),
      db.query.screens.findFirst({ where: eq(schema.screens.id, show.screenId) }),
      db.query.payments.findFirst({
        where: eq(schema.payments.bookingId, b.id),
        orderBy: desc(schema.payments.createdAt),
      }),
      db.query.refunds.findFirst({ where: eq(schema.refunds.bookingId, b.id) }),
      db.select().from(schema.bookingSeats).where(eq(schema.bookingSeats.bookingId, b.id)),
      db
        .select()
        .from(schema.bookingChanges)
        .where(eq(schema.bookingChanges.bookingId, b.id))
        .orderBy(asc(schema.bookingChanges.createdAt)),
      db.query.bookingExtras.findFirst({ where: eq(schema.bookingExtras.bookingId, b.id) }),
      db
        .select()
        .from(schema.bookingOrders)
        .where(eq(schema.bookingOrders.bookingId, b.id))
        .orderBy(asc(schema.bookingOrders.createdAt)),
      db.query.showEvents.findFirst({ where: eq(schema.showEvents.showId, b.showId) }),
    ]);
  const active = seatRows.filter((r) => !r.releasedAt);
  const live = b.status === "paid" || b.status === "checked_in";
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
      status: show.status,
      event: event?.kind ?? null,
    },
    seats: (live && active.length ? active : b.breakdown.seats)
      .map((s) => ({
        seatId: s.seatId,
        label: s.label,
        category: s.category,
        pricePaise: s.pricePaise,
      }))
      .sort((x, y) => x.label.localeCompare(y.label, "en", { numeric: true })),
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
          reference: refund.providerRefundId,
        }
      : null,
    changes: changes.map((c) => ({
      kind: c.kind,
      seatsOut: c.seatsOut,
      seatsIn: c.seatsIn,
      feePaise: c.feePaise,
      chargePaise: c.chargePaise,
      refundPaise: c.refundPaise,
      refundStatus: c.refundStatus,
      reference: c.providerRefundId,
      at: c.createdAt.toISOString(),
    })),
    extras: {
      payMode: extras?.payMode ?? "online",
      fnbPickup: extras?.fnbPickup ?? null,
      business: extras?.business ?? null,
    },
    orders: orders
      .filter((o) => o.kind !== "change")
      .map((o) => ({
        id: o.id,
        kind: o.kind,
        label: o.label,
        amountPaise: o.amountPaise,
        status: o.status,
        payload: o.kind === "snacks" ? o.payload : {},
      })),
    express: b.channel === "web" || b.channel === "whatsapp",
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
