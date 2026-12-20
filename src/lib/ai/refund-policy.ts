import type { CancellationQuote } from "@/lib/types";

export interface RefundCase {
  quote: CancellationQuote;
  /** Other cancellations by the same phone in the last 30 days. */
  recentCancellations: number;
  checkedIn: boolean;
}

export const REFUND_RULES = {
  autoApproveMaxPaise: 300000,
  maxRecentCancellations: 2,
};

export interface RefundDecision {
  decision: "approve" | "flag" | "deny";
  reasons: string[];
}

/** Clear cases inside the published policy are approved by rules; anything unusual goes to a person. */
export function assessRefund(c: RefundCase, rules = REFUND_RULES): RefundDecision {
  if (!c.quote.allowed) return { decision: "deny", reasons: [c.quote.reason ?? "outside_policy"] };
  const reasons: string[] = [];
  if (c.checkedIn) reasons.push("already checked in");
  if (c.quote.refundPaise > rules.autoApproveMaxPaise)
    reasons.push("refund above auto-approve limit");
  if (c.recentCancellations > rules.maxRecentCancellations)
    reasons.push(`${c.recentCancellations} other cancellations in 30 days`);
  if (c.quote.refundPaise > c.quote.paidPaise) reasons.push("refund larger than payment");
  return reasons.length
    ? { decision: "flag", reasons }
    : { decision: "approve", reasons: ["within policy"] };
}
