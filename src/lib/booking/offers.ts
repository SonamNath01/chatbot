import type {
  Channel,
  FilmFormat,
  OfferBenefit,
  OfferEligibility,
  PriceLine,
  SeatCategory,
} from "@/lib/types";

export interface OfferLike {
  code: string;
  title: string;
  benefit: OfferBenefit;
  eligibility: OfferEligibility;
  validFrom: Date;
  validTo: Date;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number | null;
  active: boolean;
}

export interface OfferContext {
  now: Date;
  showDayOfWeek: number;
  showMinuteOfDay: number;
  cinemaId: string;
  format: FilmFormat;
  channel: Channel;
  seats: { category: SeatCategory; pricePaise: number }[];
  fnb: (PriceLine & { slug: string })[];
  /** Previous redemptions of this offer by this phone/email. */
  priorUses: number;
  /** Whether this contact has any previous paid booking. */
  hasPriorBookings: boolean;
  cardBin?: string;
  idDeclared?: "student" | "senior";
  email?: string;
}

export type OfferResult =
  { ok: true; discountPaise: number } | { ok: false; code: OfferRejection; message: string };

export type OfferRejection =
  | "inactive"
  | "expired"
  | "not_started"
  | "exhausted"
  | "user_limit"
  | "min_tickets"
  | "max_tickets"
  | "wrong_day"
  | "wrong_time"
  | "wrong_category"
  | "wrong_format"
  | "wrong_cinema"
  | "card_required"
  | "card_not_eligible"
  | "id_required"
  | "min_subtotal"
  | "wrong_channel"
  | "new_customers_only"
  | "email_domain"
  | "no_effect";

const DAY = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const reject = (code: OfferRejection, message: string): OfferResult => ({
  ok: false,
  code,
  message,
});

export function evaluateOffer(offer: OfferLike, ctx: OfferContext): OfferResult {
  const e = offer.eligibility;
  if (!offer.active) return reject("inactive", "This offer isn't running any more.");
  if (ctx.now < offer.validFrom) return reject("not_started", "This offer hasn't started yet.");
  if (ctx.now > offer.validTo) return reject("expired", "This offer has expired.");
  if (offer.usageLimit != null && offer.usedCount >= offer.usageLimit)
    return reject("exhausted", "This offer has been fully claimed.");
  if (offer.perUserLimit != null && ctx.priorUses >= offer.perUserLimit)
    return reject("user_limit", `You've already used ${offer.code} the maximum number of times.`);
  if (e.newCustomersOnly && ctx.hasPriorBookings)
    return reject("new_customers_only", "This offer is for first bookings only.");
  if (e.channels?.length && !e.channels.includes(ctx.channel))
    return reject("wrong_channel", `This offer works only on ${e.channels.join(" / ")}.`);
  if (e.minTickets && ctx.seats.length < e.minTickets)
    return reject("min_tickets", `Add at least ${e.minTickets} tickets to use this offer.`);
  if (e.maxTickets && ctx.seats.length > e.maxTickets)
    return reject("max_tickets", `This offer covers up to ${e.maxTickets} tickets.`);
  if (e.daysOfWeek?.length && !e.daysOfWeek.includes(ctx.showDayOfWeek))
    return reject(
      "wrong_day",
      `Valid only for shows on ${e.daysOfWeek.map((d) => DAY[d]).join(", ")}.`,
    );
  if (e.startMinute != null && ctx.showMinuteOfDay < e.startMinute)
    return reject("wrong_time", `Valid for shows starting from ${hhmm(e.startMinute)}.`);
  if (e.endMinute != null && ctx.showMinuteOfDay >= e.endMinute)
    return reject("wrong_time", `Valid for shows starting before ${hhmm(e.endMinute)}.`);
  if (e.formats?.length && !e.formats.includes(ctx.format))
    return reject("wrong_format", "Not valid for this format.");
  if (e.cinemaIds?.length && !e.cinemaIds.includes(ctx.cinemaId))
    return reject("wrong_cinema", "Not valid at this cinema.");
  if (e.categories?.length && !ctx.seats.some((s) => e.categories!.includes(s.category)))
    return reject("wrong_category", `Valid only on ${e.categories.join(" / ")} seats.`);
  if (e.cardBins?.length) {
    if (!ctx.cardBin)
      return reject(
        "card_required",
        "Enter the first 6 digits of your card to check this bank offer.",
      );
    if (!e.cardBins.some((b) => ctx.cardBin!.startsWith(b)))
      return reject("card_not_eligible", "That card isn't part of this bank offer.");
  }
  if (e.emailDomains?.length) {
    const domain = ctx.email?.split("@")[1]?.trim().toLowerCase();
    if (!domain || !e.emailDomains.some((d) => domain === d || domain.endsWith(`.${d}`)))
      return reject(
        "email_domain",
        `Use your work email (${e.emailDomains.map((d) => `@${d}`).join(", ")}) to use this code.`,
      );
  }
  if (e.requiresId && ctx.idDeclared !== e.requiresId)
    return reject("id_required", `Confirm you'll show a valid ${e.requiresId} ID at entry.`);

  const ticketTotal = ctx.seats.reduce((s, x) => s + x.pricePaise, 0);
  const fnbTotal = ctx.fnb.reduce((s, x) => s + x.totalPaise, 0);
  if (e.minSubtotalPaise && ticketTotal + fnbTotal < e.minSubtotalPaise)
    return reject(
      "min_subtotal",
      `Spend at least ₹${Math.round(e.minSubtotalPaise / 100)} to use this offer.`,
    );

  const discount = computeDiscount(offer.benefit, ctx, ticketTotal, fnbTotal, e.categories);
  if (discount <= 0)
    return reject("no_effect", "This offer doesn't apply to what's in your order.");
  return { ok: true, discountPaise: Math.min(discount, ticketTotal + fnbTotal) };
}

function computeDiscount(
  b: OfferBenefit,
  ctx: OfferContext,
  ticketTotal: number,
  fnbTotal: number,
  categories?: SeatCategory[],
): number {
  const base = (to: "tickets" | "fnb" | "total") =>
    to === "tickets" ? ticketTotal : to === "fnb" ? fnbTotal : ticketTotal + fnbTotal;
  switch (b.type) {
    case "percent": {
      const d = Math.round((base(b.appliesTo) * b.percent) / 100);
      return b.maxPaise ? Math.min(d, b.maxPaise) : d;
    }
    case "flat":
      return Math.min(b.amountPaise, base(b.appliesTo));
    case "bogo": {
      const eligible = ctx.seats
        .filter((s) => !b.category || s.category === b.category)
        .map((s) => s.pricePaise)
        .sort((a, z) => a - z);
      const free = Math.floor(eligible.length / 2);
      return eligible.slice(0, free).reduce((s, x) => s + x, 0);
    }
    case "seat_price":
      return ctx.seats
        .filter(
          (s) =>
            (!b.category || s.category === b.category) &&
            (!categories?.length || categories.includes(s.category)),
        )
        .reduce((s, x) => s + Math.max(0, x.pricePaise - b.pricePaise), 0);
    case "fnb_combo":
      return ctx.fnb
        .filter((l) => l.slug === b.itemSlug)
        .reduce((s, l) => s + Math.max(0, l.unitPaise - b.pricePaise) * l.qty, 0);
  }
}
