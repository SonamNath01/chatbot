import { describe, expect, it } from "vitest";
import { DEFAULT_BOOKING_SETTINGS } from "./config";
import { invoiceLines } from "./invoice";
import { applyDeal, buildBreakdown, dealFor, DEFAULT_TAX_RATES } from "./pricing";

const sac = DEFAULT_BOOKING_SETTINGS.invoice;
const b = buildBreakdown({
  seats: [
    { seatId: "a", label: "A1", category: "classic", pricePaise: 9000 },
    { seatId: "b", label: "F1", category: "prime", pricePaise: 30000 },
  ],
  fnb: [{ label: "Combo", qty: 1, unitPaise: 42000, totalPaise: 42000 }],
  discountPaise: 5000,
  offer: { code: "X", title: "X" },
});

describe("invoiceLines", () => {
  it("adds up to the amount paid", () => {
    expect(invoiceLines(b, sac).totalPaise).toBe(b.totalPaise);
  });

  it("taxes tickets at 12% up to ₹100 and 18% above", () => {
    const rates = invoiceLines(b, sac)
      .lines.filter((l) => l.sac === sac.sacTickets)
      .map((l) => l.ratePercent);
    expect(rates.sort()).toEqual([12, 18]);
  });

  it("splits GST into CGST and SGST", () => {
    const inv = invoiceLines(b, sac);
    expect(inv.taxablePaise + inv.cgstPaise + inv.sgstPaise).toBe(inv.totalPaise);
  });

  it("charges fee GST on top of the fee", () => {
    const fee = invoiceLines(b, sac).lines.find((l) => l.sac === sac.sacFee)!;
    expect(fee).toMatchObject({ taxablePaise: 6000, totalPaise: 6000 + 1080 });
  });
});

describe("configurable taxes", () => {
  it("uses the convenience fee and GST rates from settings", () => {
    const r = buildBreakdown(
      { seats: b.seats, fnb: [], discountPaise: 0, offer: null },
      { ...DEFAULT_TAX_RATES, convenienceFeePerTicketPaise: 2000, convenienceGstPercent: 18 },
    );
    expect(r.convenienceFeePaise).toBe(4000);
    expect(r.convenienceGstPaise).toBe(720);
  });

  it("takes credits off the total but never below zero", () => {
    const r = buildBreakdown({
      seats: b.seats,
      fnb: [],
      discountPaise: 0,
      offer: null,
      credits: [{ kind: "points", label: "Points", paise: 10_000_000 }],
    });
    expect(r.totalPaise).toBe(0);
  });
});

describe("deals", () => {
  const rules = {
    lastMinute: { enabled: true, minutesBefore: 120, percent: 20 },
    quietShow: { enabled: true, withinHours: 36, maxOccupancy: 0.2, percent: 10 },
  };
  const now = new Date("2026-12-20T10:00:00Z");
  const at = (h: number) => new Date(now.getTime() + h * 3600_000);

  it("gives the last-minute deal inside the window", () => {
    expect(dealFor(rules, { startsAt: at(1.5), now, occupancy: 0.9 })).toEqual({
      kind: "last_minute",
      percent: 20,
    });
  });
  it("gives the quiet-show deal to near-empty shows coming up soon", () => {
    expect(dealFor(rules, { startsAt: at(5), now, occupancy: 0.1 })).toEqual({
      kind: "quiet",
      percent: 10,
    });
    expect(dealFor(rules, { startsAt: at(5), now, occupancy: 0.5 })).toBeNull();
    expect(dealFor(rules, { startsAt: at(72), now, occupancy: 0 })).toBeNull();
  });
  it("never applies after the show starts", () => {
    expect(dealFor(rules, { startsAt: at(-0.1), now, occupancy: 0 })).toBeNull();
  });
  it("rounds discounted prices to whole rupees", () => {
    expect(applyDeal(25500, { kind: "last_minute", percent: 20 })).toBe(20400);
  });
});
