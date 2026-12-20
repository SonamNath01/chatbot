import { addBusinessDays } from "date-fns";
import type { BookingStatus } from "@/lib/types";

export type TicketReason = "unknown" | "cancelled" | "used" | "over" | "unpaid";

/** Valid means paid, not yet scanned and the show hasn't ended. */
export function ticketVerdict(
  status: BookingStatus,
  endsAt: Date,
  now = new Date(),
): TicketReason | null {
  if (status === "checked_in") return "used";
  if (status === "cancelled" || status === "refunded") return "cancelled";
  if (status !== "paid") return "unpaid";
  if (endsAt.getTime() <= now.getTime()) return "over";
  return null;
}

export type RefundStep = "requested" | "processing" | "processed" | "credited";
export const REFUND_STEPS: RefundStep[] = ["requested", "processing", "processed", "credited"];

/**
 * Where a refund is, from the refunds row timeline. "Credited" is an estimate: banks take up to
 * 7 working days after the gateway sends it, so it ticks over once that window has passed.
 */
export function refundProgress(
  r: { status: string; timeline: { at: string; status: string }[] },
  now = new Date(),
) {
  const at = (s: string) => r.timeline.find((t) => t.status === s)?.at ?? null;
  const processedAt = at("processed");
  const creditBy = processedAt ? addBusinessDays(new Date(processedAt), 7) : null;
  const reached: Record<RefundStep, string | null> = {
    requested: at("requested") ?? r.timeline[0]?.at ?? null,
    processing: at("processing") ?? processedAt,
    processed: processedAt,
    credited: creditBy && creditBy <= now ? creditBy.toISOString() : null,
  };
  return {
    failed: r.status === "failed",
    steps: REFUND_STEPS.map((step) => ({ step, at: reached[step], done: !!reached[step] })),
    creditBy: creditBy?.toISOString() ?? null,
  };
}
