import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { istDayOfWeek, istMinuteOfDay } from "@/lib/time";
import type { Channel, Language, PriceBreakdown, PriceLine } from "@/lib/types";
import { BookingError } from "./errors";
import { assertPaymentsAvailable, createOrder, gatewayName } from "./gateway";
import { getSessionHolds, getShowContext, isUniqueViolation, pricesForShow } from "./holds";
import { evaluateOffer, type OfferLike } from "./offers";
import { buildBreakdown, PAYMENT_GRACE_MINUTES } from "./pricing";
import { newBookingCode, newSerial } from "./tickets";

export interface OrderInput {
  showId: string;
  sessionId: string;
  fnb?: { itemId: string; qty: number }[];
  offerCode?: string | null;
  cardBin?: string;
  idDeclared?: "student" | "senior";
  contact?: { phone?: string | null; email?: string | null; name?: string | null };
  channel?: Channel;
}

export const normalisePhone = (p?: string | null) => {
  if (!p) return null;
  const d = p.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `+91${d.slice(-10)}`;
};

export interface Quote {
  breakdown: PriceBreakdown;
  holdExpiresAt: string;
  offerError: { code: string; message: string } | null;
  fnbItems: { itemId: string; qty: number; unitPaise: number }[];
}

export async function quoteOrder(input: OrderInput): Promise<Quote> {
  const show = await getShowContext(input.showId);
  const holds = await getSessionHolds(input.showId, input.sessionId);
  if (!holds.length) throw new BookingError("NO_SEATS_HELD", "Your seat hold has expired. Pick your seats again.");
  const prices = await pricesForShow(show);
  const seats = holds
    .map((h) => ({ seatId: h.seatId, label: h.label, category: h.category, pricePaise: prices[h.category] }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));

  const fnbReq = (input.fnb ?? []).filter((f) => f.qty > 0);
  const items = fnbReq.length
    ? await db.select().from(schema.fnbItems).where(and(inArray(schema.fnbItems.id, fnbReq.map((f) => f.itemId)), eq(schema.fnbItems.active, true)))
    : [];
  const fnb: (PriceLine & { slug: string; itemId: string })[] = fnbReq.flatMap((f) => {
    const it = items.find((i) => i.id === f.itemId);
    if (!it) return [];
    const qty = Math.min(20, Math.max(1, Math.floor(f.qty)));
    return [{ itemId: it.id, slug: it.slug, label: it.name.en, qty, unitPaise: it.pricePaise, totalPaise: it.pricePaise * qty }];
  });

  let discountPaise = 0;
  let offer: PriceBreakdown["offer"] = null;
  let offerError: Quote["offerError"] = null;
  const code = input.offerCode?.trim().toUpperCase();
  if (code) {
    const o = await db.query.offers.findFirst({ where: eq(schema.offers.code, code) });
    if (!o) offerError = { code: "not_found", message: `We couldn't find the code ${code}.` };
    else {
      const contact = normalisePhone(input.contact?.phone) ?? input.contact?.email?.toLowerCase() ?? null;
      const [prior] = contact
        ? await db
            .select({ n: sql<number>`count(*)::int` })
            .from(schema.offerRedemptions)
            .where(and(eq(schema.offerRedemptions.offerId, o.id), eq(schema.offerRedemptions.contact, contact)))
        : [{ n: 0 }];
      const [priorBookings] = contact
        ? await db
            .select({ n: sql<number>`count(*)::int` })
            .from(schema.bookings)
            .where(and(sql`(${schema.bookings.contactPhone} = ${contact} or ${schema.bookings.contactEmail} = ${contact})`, inArray(schema.bookings.status, ["paid", "checked_in", "cancelled", "refunded"])))
        : [{ n: 0 }];
      const res = evaluateOffer({ ...(o as unknown as OfferLike), title: o.title.en }, {
        now: new Date(),
        showDayOfWeek: istDayOfWeek(show.startsAt),
        showMinuteOfDay: istMinuteOfDay(show.startsAt),
        cinemaId: show.cinemaId,
        format: show.format,
        channel: input.channel ?? "web",
        seats,
        fnb,
        priorUses: prior?.n ?? 0,
        hasPriorBookings: (priorBookings?.n ?? 0) > 0,
        cardBin: input.cardBin,
        idDeclared: input.idDeclared,
      });
      if (res.ok) {
        discountPaise = res.discountPaise;
        offer = { code: o.code, title: o.title.en };
      } else offerError = { code: res.code, message: res.message };
    }
  }

  const breakdown = buildBreakdown({ seats, fnb: fnb.map(({ label, qty, unitPaise, totalPaise }) => ({ label, qty, unitPaise, totalPaise })), discountPaise, offer });
  const holdExpiresAt = holds.reduce((m, h) => (h.expiresAt < m ? h.expiresAt : m), holds[0].expiresAt).toISOString();
  return { breakdown, holdExpiresAt, offerError, fnbItems: fnb.map((f) => ({ itemId: f.itemId, qty: f.qty, unitPaise: f.unitPaise })) };
}

export interface CreatedBooking {
  bookingId: string;
  code: string;
  amountPaise: number;
  breakdown: PriceBreakdown;
  payment: { provider: "razorpay" | "test"; orderId: string; keyId?: string };
  expiresAt: string;
}

/** Creates a pending booking + payment order from the session's current holds. */
export async function createBooking(input: OrderInput & { language?: Language; conversationId?: string; userId?: string | null }): Promise<CreatedBooking> {
  const phone = normalisePhone(input.contact?.phone);
  const email = input.contact?.email?.trim().toLowerCase() || null;
  if (!phone && !email) throw new BookingError("CONTACT_REQUIRED", "Add a phone number or email so we can send your ticket.");
  assertPaymentsAvailable();

  const quote = await quoteOrder({ ...input, contact: { phone, email } });
  if (input.offerCode && quote.offerError) throw new BookingError("OFFER_INVALID", quote.offerError.message, quote.offerError);

  const show = await getShowContext(input.showId);
  if (show.startsAt.getTime() < Date.now() - 15 * 60_000) throw new BookingError("SHOW_STARTED", "This show has already started.");
  const cinema = await db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, show.cinemaId) });
  const expiresAt = new Date(Date.now() + PAYMENT_GRACE_MINUTES * 60_000);
  const fnb = quote.fnbItems;

  const insertBooking = () => db.transaction(async (tx) => {
    await tx
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(and(eq(schema.bookings.sessionId, input.sessionId), eq(schema.bookings.showId, input.showId), eq(schema.bookings.status, "pending")));
    const [b] = await tx
      .insert(schema.bookings)
      .values({
        code: newBookingCode(),
        serial: newSerial(cinema?.shortCode ?? "IVL", show.startsAt),
        showId: input.showId,
        userId: input.userId ?? null,
        sessionId: input.sessionId,
        contactPhone: phone,
        contactEmail: email,
        contactName: input.contact?.name?.trim() || null,
        channel: input.channel ?? "web",
        conversationId: input.conversationId ?? null,
        language: input.language ?? "en",
        seatCount: quote.breakdown.seats.length,
        fnb,
        offerCode: quote.breakdown.offer?.code ?? null,
        breakdown: quote.breakdown,
        totalPaise: quote.breakdown.totalPaise,
        expiresAt,
      })
      .returning();
    await tx
      .update(schema.seatHolds)
      .set({ expiresAt })
      .where(and(eq(schema.seatHolds.showId, input.showId), eq(schema.seatHolds.sessionId, input.sessionId)));
    return b;
  });
  const booking = await insertBooking().catch((e) => (isUniqueViolation(e) ? insertBooking() : Promise.reject(e)));

  const order = await createOrder({ amountPaise: booking.totalPaise, receipt: booking.code, notes: { bookingId: booking.id, code: booking.code } });
  await db.insert(schema.payments).values({ bookingId: booking.id, provider: order.provider, providerOrderId: order.id, amountPaise: booking.totalPaise });

  return {
    bookingId: booking.id,
    code: booking.code,
    amountPaise: booking.totalPaise,
    breakdown: quote.breakdown,
    payment: { provider: gatewayName(), orderId: order.id, keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || undefined },
    expiresAt: expiresAt.toISOString(),
  };
}
