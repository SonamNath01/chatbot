import type { FilmFormat, PriceBreakdown, PriceLine, SeatCategory } from "@/lib/types";

export const CONVENIENCE_FEE_PER_TICKET_PAISE = 3000;
export const CONVENIENCE_GST_RATE = 0.18;
export const FNB_GST_RATE = 0.05;
export const MAX_SEATS_PER_BOOKING = 10;
export const HOLD_MINUTES = 7;
export const PAYMENT_GRACE_MINUTES = 8;

export interface PriceRuleLike {
  id?: string;
  cinemaId: string | null;
  category: SeatCategory | null;
  format: FilmFormat | null;
  daysOfWeek: number[] | null;
  startMinute: number | null;
  endMinute: number | null;
  mode: "set" | "add" | "percent";
  amountPaise: number;
  priority: number;
  active: boolean;
}

export interface PriceContext {
  cinemaId: string;
  category: SeatCategory;
  format: FilmFormat;
  /** IST day of week, 0 = Sunday. */
  dayOfWeek: number;
  /** IST minute of day. */
  minuteOfDay: number;
}

/** Wheelchair and companion spaces are always charged at the Classic rate. */
const PRICE_AS: Partial<Record<SeatCategory, SeatCategory>> = { wheelchair: "classic", companion: "classic" };

function matches(rule: PriceRuleLike, ctx: PriceContext, category: SeatCategory) {
  if (!rule.active) return false;
  if (rule.cinemaId && rule.cinemaId !== ctx.cinemaId) return false;
  if (rule.category && rule.category !== category) return false;
  if (rule.format && rule.format !== ctx.format) return false;
  if (rule.daysOfWeek?.length && !rule.daysOfWeek.includes(ctx.dayOfWeek)) return false;
  if (rule.startMinute != null && ctx.minuteOfDay < rule.startMinute) return false;
  if (rule.endMinute != null && ctx.minuteOfDay >= rule.endMinute) return false;
  return true;
}

const specificity = (r: PriceRuleLike) =>
  (r.cinemaId ? 8 : 0) + (r.format ? 4 : 0) + (r.daysOfWeek?.length ? 2 : 0) + (r.startMinute != null || r.endMinute != null ? 1 : 0);

/**
 * Seat price = the most specific matching "set" rule (ties broken by priority),
 * then every matching "add" rule, then every matching "percent" rule, rounded to whole rupees.
 */
export function priceSeat(rules: PriceRuleLike[], ctx: PriceContext): number {
  const category = PRICE_AS[ctx.category] ?? ctx.category;
  const matching = rules.filter((r) => matches(r, ctx, category));
  const base = matching
    .filter((r) => r.mode === "set")
    .sort((a, b) => b.priority - a.priority || specificity(b) - specificity(a))[0];
  if (!base) throw new Error(`No base price for ${category}/${ctx.format}`);
  let price = base.amountPaise;
  const ordered = [...matching].sort((a, b) => a.priority - b.priority);
  for (const r of ordered) if (r.mode === "add") price += r.amountPaise;
  for (const r of ordered) if (r.mode === "percent") price += Math.round((price * r.amountPaise) / 10000);
  return Math.max(0, Math.round(price / 100) * 100);
}

/** GST contained in a GST-inclusive amount. Cinema tickets: 18% above ₹100, 12% at or below. */
export function includedTicketGst(pricePaise: number) {
  const rate = pricePaise > 10000 ? 0.18 : 0.12;
  return Math.round(pricePaise - pricePaise / (1 + rate));
}

export interface BreakdownInput {
  seats: { seatId: string; label: string; category: SeatCategory; pricePaise: number }[];
  fnb: PriceLine[];
  discountPaise: number;
  offer: { code: string; title: string } | null;
}

export function buildBreakdown(input: BreakdownInput): PriceBreakdown {
  const ticketsPaise = input.seats.reduce((s, x) => s + x.pricePaise, 0);
  const fnbPaise = input.fnb.reduce((s, l) => s + l.totalPaise, 0);
  const discountPaise = Math.min(input.discountPaise, ticketsPaise + fnbPaise);
  const convenienceFeePaise = input.seats.length * CONVENIENCE_FEE_PER_TICKET_PAISE;
  const convenienceGstPaise = Math.round(convenienceFeePaise * CONVENIENCE_GST_RATE);
  const ticketShare = ticketsPaise + fnbPaise > 0 ? ticketsPaise / (ticketsPaise + fnbPaise) : 1;
  const ticketDiscount = Math.round(discountPaise * ticketShare);
  const ticketGst = input.seats.reduce(
    (s, x) => s + includedTicketGst(Math.round(x.pricePaise - ticketDiscount / Math.max(1, input.seats.length))),
    0,
  );
  const fnbNet = fnbPaise - (discountPaise - ticketDiscount);
  const fnbGst = Math.round(fnbNet - fnbNet / (1 + FNB_GST_RATE));
  return {
    seats: input.seats,
    ticketsPaise,
    fnb: input.fnb,
    fnbPaise,
    discountPaise,
    offer: input.offer,
    convenienceFeePaise,
    convenienceGstPaise,
    includedGstPaise: ticketGst + fnbGst,
    totalPaise: ticketsPaise + fnbPaise - discountPaise + convenienceFeePaise + convenienceGstPaise,
  };
}
