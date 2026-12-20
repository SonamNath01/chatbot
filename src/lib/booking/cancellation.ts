import type { CancellationPolicy, CancellationQuote, PriceBreakdown } from "@/lib/types";

export const DEFAULT_CANCELLATION_POLICY: CancellationPolicy = {
  tiers: [
    { minHoursBefore: 4, refundPercent: 100, feePerTicketPaise: 2000 },
    { minHoursBefore: 1, refundPercent: 50, feePerTicketPaise: 0 },
  ],
  refundConvenienceFee: false,
  refundFnb: true,
};

export function describePolicy(p: CancellationPolicy) {
  const tiers = [...p.tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const parts = tiers.map((t, i) => {
    const upper = i === 0 ? null : tiers[i - 1].minHoursBefore;
    const window =
      upper == null
        ? `${t.minHoursBefore}h or more before the show`
        : `between ${upper}h and ${t.minHoursBefore}h before`;
    const fee = t.feePerTicketPaise ? ` minus ₹${t.feePerTicketPaise / 100}/ticket` : "";
    return `${window}: ${t.refundPercent}% refund${fee}`;
  });
  const last = tiers[tiers.length - 1];
  parts.push(`under ${last?.minHoursBefore ?? 0}h: no cancellation`);
  return parts.join("; ") + (p.refundConvenienceFee ? "." : ". Convenience fee is non-refundable.");
}

export function quoteCancellation(args: {
  policy: CancellationPolicy;
  status: string;
  showStartsAt: Date;
  now: Date;
  breakdown: PriceBreakdown;
  paidPaise: number;
  /** Seats still on the booking; defaults to every seat in the breakdown. */
  activeSeatIds?: string[];
  /** Seats to cancel; defaults to all active seats. */
  seatIds?: string[];
  /** Already refunded through earlier partial cancellations or changes. */
  refundedPaise?: number;
}): CancellationQuote {
  const { policy, breakdown } = args;
  const active = args.activeSeatIds ?? breakdown.seats.map((s) => s.seatId);
  const cancel = (args.seatIds ?? active).filter((id) => active.includes(id));
  const all = cancel.length === active.length;
  const hoursBefore = (args.showStartsAt.getTime() - args.now.getTime()) / 3_600_000;
  const base = {
    hoursBefore: Math.round(hoursBefore * 100) / 100,
    paidPaise: args.paidPaise,
    policyText: describePolicy(policy),
    seatCount: cancel.length,
    windowEndsInMinutes: null,
  };
  const no = (reason: CancellationQuote["reason"]): CancellationQuote => ({
    ...base,
    allowed: false,
    reason,
    percent: 0,
    feePaise: 0,
    refundPaise: 0,
  });

  if (args.status === "cancelled" || args.status === "refunded") return no("already_cancelled");
  if (args.status !== "paid") return no("not_paid");
  if (hoursBefore <= 0) return no("show_started");
  if (!cancel.length) return no("already_cancelled");

  const tier = [...policy.tiers]
    .sort((a, b) => b.minHoursBefore - a.minHoursBefore)
    .find((t) => hoursBefore >= t.minHoursBefore);
  if (!tier || tier.refundPercent <= 0) return no("too_late");

  const ticketNet = cancel.reduce((sum, id) => sum + seatNet(breakdown, id), 0);
  const fnbNet = breakdown.fnbPaise - discountShare(breakdown, "fnb");
  const fees =
    ((breakdown.convenienceFeePaise + breakdown.convenienceGstPaise) * cancel.length) /
    Math.max(1, breakdown.seats.length);
  const refundable =
    ticketNet +
    (all && policy.refundFnb ? fnbNet : 0) +
    (policy.refundConvenienceFee ? Math.round(fees) : 0);
  const feePaise = tier.feePerTicketPaise * cancel.length;
  const cap = args.paidPaise - (args.refundedPaise ?? 0);
  const due = Math.round((refundable * tier.refundPercent) / 100) - feePaise;
  const creditPaise = all
    ? (breakdown.credits ?? [])
        .filter((c) => c.kind !== "pass")
        .reduce((sum, c) => sum + Math.round((c.paise * tier.refundPercent) / 100), 0)
    : 0;
  const refundPaise = Math.max(0, Math.min(cap, due - creditPaise));
  const ok = due > 0 && (refundPaise > 0 || creditPaise > 0);
  return {
    ...base,
    windowEndsInMinutes: Math.floor((hoursBefore - tier.minHoursBefore) * 60),
    allowed: ok,
    reason: ok ? undefined : "too_late",
    percent: tier.refundPercent,
    feePaise,
    refundPaise,
    creditPaise,
  };
}

/** What one seat actually cost after the order's discount, split across tickets by price. */
export function seatNet(b: PriceBreakdown, seatId: string) {
  const seat = b.seats.find((s) => s.seatId === seatId);
  if (!seat || !b.ticketsPaise) return 0;
  return (
    seat.pricePaise - Math.round((discountShare(b, "tickets") * seat.pricePaise) / b.ticketsPaise)
  );
}

function discountShare(b: PriceBreakdown, part: "tickets" | "fnb") {
  const total = b.ticketsPaise + b.fnbPaise;
  if (!total || !b.discountPaise) return 0;
  const t = Math.round((b.discountPaise * b.ticketsPaise) / total);
  return part === "tickets" ? t : b.discountPaise - t;
}
