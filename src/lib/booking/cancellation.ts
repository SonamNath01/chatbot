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
}): CancellationQuote {
  const { policy, breakdown } = args;
  const hoursBefore = (args.showStartsAt.getTime() - args.now.getTime()) / 3_600_000;
  const base = {
    hoursBefore: Math.round(hoursBefore * 100) / 100,
    paidPaise: args.paidPaise,
    policyText: describePolicy(policy),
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

  const tier = [...policy.tiers]
    .sort((a, b) => b.minHoursBefore - a.minHoursBefore)
    .find((t) => hoursBefore >= t.minHoursBefore);
  if (!tier || tier.refundPercent <= 0) return no("too_late");

  const ticketNet = breakdown.ticketsPaise - discountShare(breakdown, "tickets");
  const fnbNet = breakdown.fnbPaise - discountShare(breakdown, "fnb");
  const fees = breakdown.convenienceFeePaise + breakdown.convenienceGstPaise;
  const refundable =
    ticketNet + (policy.refundFnb ? fnbNet : 0) + (policy.refundConvenienceFee ? fees : 0);
  const feePaise = tier.feePerTicketPaise * breakdown.seats.length;
  const refundPaise = Math.max(
    0,
    Math.min(args.paidPaise, Math.round((refundable * tier.refundPercent) / 100) - feePaise),
  );
  return {
    ...base,
    allowed: refundPaise > 0,
    reason: refundPaise > 0 ? undefined : "too_late",
    percent: tier.refundPercent,
    feePaise,
    refundPaise,
  };
}

function discountShare(b: PriceBreakdown, part: "tickets" | "fnb") {
  const total = b.ticketsPaise + b.fnbPaise;
  if (!total || !b.discountPaise) return 0;
  const t = Math.round((b.discountPaise * b.ticketsPaise) / total);
  return part === "tickets" ? t : b.discountPaise - t;
}
