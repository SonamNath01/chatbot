import { describe, expect, it } from "vitest";
import type { PriceBreakdown } from "@/lib/types";
import { DEFAULT_CANCELLATION_POLICY, quoteCancellation } from "./cancellation";
import { buildBreakdown } from "./pricing";

const breakdown: PriceBreakdown = buildBreakdown({
  seats: [
    { seatId: "a", label: "F1", category: "prime", pricePaise: 30000 },
    { seatId: "b", label: "F2", category: "prime", pricePaise: 30000 },
  ],
  fnb: [{ label: "Combo", qty: 1, unitPaise: 42000, totalPaise: 42000 }],
  discountPaise: 0,
  offer: null,
});
const show = new Date("2026-12-20T15:00:00Z");
const at = (hoursBefore: number) => new Date(show.getTime() - hoursBefore * 3600_000);
const q = (hoursBefore: number, status = "paid", b = breakdown) =>
  quoteCancellation({
    policy: DEFAULT_CANCELLATION_POLICY,
    status,
    showStartsAt: show,
    now: at(hoursBefore),
    breakdown: b,
    paidPaise: b.totalPaise,
  });

describe("quoteCancellation", () => {
  it("counts restored credits against the refund, so the fee still applies", () => {
    const b = { ...breakdown, credits: [{ kind: "gift_card", label: "Gift card", paise: 50000 }] };
    const at6 = quoteCancellation({
      policy: DEFAULT_CANCELLATION_POLICY,
      status: "paid",
      showStartsAt: show,
      now: at(6),
      breakdown: b,
      paidPaise: b.totalPaise - 50000,
    });
    expect(at6).toMatchObject({ allowed: true, refundPaise: 98000 - 50000, creditPaise: 50000 });
    const at2 = quoteCancellation({
      policy: DEFAULT_CANCELLATION_POLICY,
      status: "paid",
      showStartsAt: show,
      now: at(2),
      breakdown: b,
      paidPaise: b.totalPaise - 50000,
    });
    expect(at2).toMatchObject({ refundPaise: 51000 - 25000, creditPaise: 25000 });
  });
  it("refunds tickets + F&B minus ₹20/ticket at 4h or more", () => {
    const r = q(6);
    expect(r.allowed).toBe(true);
    expect(r.percent).toBe(100);
    expect(r.feePaise).toBe(4000);
    expect(r.refundPaise).toBe(60000 + 42000 - 4000);
  });
  it("is exactly 100% at the 4h boundary", () => expect(q(4).percent).toBe(100));
  it("refunds 50% between 4h and 1h", () => {
    const r = q(2);
    expect(r.percent).toBe(50);
    expect(r.refundPaise).toBe(51000);
  });
  it("is 50% at exactly 1h", () => expect(q(1).percent).toBe(50));
  it("blocks cancellation under 1h", () =>
    expect(q(0.5)).toMatchObject({ allowed: false, reason: "too_late", refundPaise: 0 }));
  it("blocks after the show started", () =>
    expect(q(-0.1)).toMatchObject({ allowed: false, reason: "show_started" }));
  it("blocks unpaid and already cancelled bookings", () => {
    expect(q(10, "pending")).toMatchObject({ allowed: false, reason: "not_paid" });
    expect(q(10, "cancelled")).toMatchObject({ allowed: false, reason: "already_cancelled" });
  });
  it("never refunds the convenience fee by default", () =>
    expect(q(10).refundPaise).toBeLessThan(breakdown.totalPaise - breakdown.convenienceFeePaise));
  it("shares discounts proportionally", () => {
    const d = buildBreakdown({
      seats: breakdown.seats,
      fnb: breakdown.fnb,
      discountPaise: 10200,
      offer: { code: "X", title: "X" },
    });
    expect(q(6, "paid", d).refundPaise).toBe(60000 + 42000 - 10200 - 4000);
  });
  it("respects a custom policy", () => {
    const r = quoteCancellation({
      policy: {
        tiers: [{ minHoursBefore: 24, refundPercent: 80, feePerTicketPaise: 0 }],
        refundConvenienceFee: true,
        refundFnb: false,
      },
      status: "paid",
      showStartsAt: show,
      now: at(30),
      breakdown,
      paidPaise: breakdown.totalPaise,
    });
    expect(r.refundPaise).toBe(
      Math.round((60000 + breakdown.convenienceFeePaise + breakdown.convenienceGstPaise) * 0.8),
    );
  });
});

describe("partial cancellation", () => {
  const part = (seatIds: string[], activeSeatIds = ["a", "b"], refundedPaise = 0) =>
    quoteCancellation({
      policy: DEFAULT_CANCELLATION_POLICY,
      status: "paid",
      showStartsAt: show,
      now: at(6),
      breakdown,
      paidPaise: breakdown.totalPaise,
      seatIds,
      activeSeatIds,
      refundedPaise,
    });

  it("refunds one seat's ticket minus its fee and keeps the food", () => {
    expect(part(["a"])).toMatchObject({ allowed: true, seatCount: 1, refundPaise: 30000 - 2000 });
  });

  it("refunds the food with the last remaining seat", () => {
    expect(part(["b"], ["b"], 28000).refundPaise).toBe(30000 + 42000 - 2000);
  });

  it("never refunds more than was paid in total", () => {
    expect(part(["b"], ["b"], breakdown.totalPaise - 100).refundPaise).toBe(100);
  });

  it("reports minutes left in the current window", () => {
    expect(part(["a"]).windowEndsInMinutes).toBe(120);
  });
});
