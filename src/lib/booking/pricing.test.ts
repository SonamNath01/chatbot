import { describe, expect, it } from "vitest";
import { buildBreakdown, includedTicketGst, priceSeat, type PriceRuleLike } from "./pricing";

const r = (p: Partial<PriceRuleLike>): PriceRuleLike => ({
  cinemaId: null,
  category: null,
  format: null,
  daysOfWeek: null,
  startMinute: null,
  endMinute: null,
  mode: "set",
  amountPaise: 0,
  priority: 0,
  active: true,
  ...p,
});
const rules = [
  r({ category: "classic", amountPaise: 18000 }),
  r({ category: "prime", amountPaise: 25000 }),
  r({ category: "prime", amountPaise: 28000, cinemaId: "amd", priority: 1 }),
  r({ format: "vistara", mode: "add", amountPaise: 15000 }),
  r({ daysOfWeek: [5, 6, 0], startMinute: 1020, mode: "percent", amountPaise: 1000 }),
  r({ daysOfWeek: [1, 2, 3, 4], endMinute: 720, mode: "percent", amountPaise: -2000 }),
];
const ctx = {
  cinemaId: "srt",
  category: "classic" as const,
  format: "2d" as const,
  dayOfWeek: 3,
  minuteOfDay: 900,
};

describe("priceSeat", () => {
  it("uses the base price", () => expect(priceSeat(rules, ctx)).toBe(18000));
  it("prefers the cinema-specific set rule", () =>
    expect(priceSeat(rules, { ...ctx, category: "prime", cinemaId: "amd" })).toBe(28000));
  it("adds format surcharges", () =>
    expect(priceSeat(rules, { ...ctx, format: "vistara" })).toBe(33000));
  it("applies weekend evening uplift after surcharges", () =>
    expect(priceSeat(rules, { ...ctx, format: "vistara", dayOfWeek: 6, minuteOfDay: 1140 })).toBe(
      36300,
    ));
  it("discounts weekday mornings and rounds to whole rupees", () =>
    expect(priceSeat(rules, { ...ctx, minuteOfDay: 600 })).toBe(14400));
  it("prices wheelchair and companion spaces as classic", () => {
    expect(priceSeat(rules, { ...ctx, category: "wheelchair" })).toBe(18000);
    expect(priceSeat(rules, { ...ctx, category: "companion" })).toBe(18000);
  });
  it("ignores inactive rules", () =>
    expect(
      priceSeat(
        [...rules, r({ category: "classic", amountPaise: 1, priority: 9, active: false })],
        ctx,
      ),
    ).toBe(18000));
  it("throws when no base exists", () =>
    expect(() => priceSeat(rules, { ...ctx, category: "recliner" })).toThrow());
});

describe("buildBreakdown", () => {
  const seats = [
    { seatId: "a", label: "F1", category: "prime" as const, pricePaise: 30000 },
    { seatId: "b", label: "F2", category: "prime" as const, pricePaise: 30000 },
  ];
  it("adds convenience fee + 18% GST per ticket", () => {
    const b = buildBreakdown({ seats, fnb: [], discountPaise: 0, offer: null });
    expect(b.ticketsPaise).toBe(60000);
    expect(b.convenienceFeePaise).toBe(6000);
    expect(b.convenienceGstPaise).toBe(1080);
    expect(b.totalPaise).toBe(67080);
  });
  it("subtracts discounts and caps them at the subtotal", () => {
    const b = buildBreakdown({
      seats,
      fnb: [{ label: "Combo", qty: 1, unitPaise: 42000, totalPaise: 42000 }],
      discountPaise: 500000,
      offer: { code: "X", title: "X" },
    });
    expect(b.discountPaise).toBe(102000);
    expect(b.totalPaise).toBe(7080);
  });
  it("reports included GST at 18% above ₹100 and 12% below", () => {
    expect(includedTicketGst(11800)).toBe(1800);
    expect(includedTicketGst(9900)).toBe(Math.round(9900 - 9900 / 1.12));
  });
});
