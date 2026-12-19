import { describe, expect, it } from "vitest";
import { evaluateOffer, type OfferContext, type OfferLike } from "./offers";

const base: OfferLike = {
  code: "T",
  title: "T",
  benefit: { type: "percent", percent: 20, appliesTo: "tickets" },
  eligibility: {},
  validFrom: new Date("2026-01-01"),
  validTo: new Date("2027-01-01"),
  usageLimit: null,
  usedCount: 0,
  perUserLimit: null,
  active: true,
};
const ctx: OfferContext = {
  now: new Date("2026-12-19T10:00:00Z"),
  showDayOfWeek: 2,
  showMinuteOfDay: 900,
  cinemaId: "c1",
  format: "2d",
  channel: "web",
  seats: [
    { category: "classic", pricePaise: 20000 },
    { category: "classic", pricePaise: 20000 },
  ],
  fnb: [],
  priorUses: 0,
  hasPriorBookings: false,
};
const o = (p: Partial<OfferLike>) => ({ ...base, ...p });

describe("evaluateOffer", () => {
  it("applies a percent discount", () =>
    expect(evaluateOffer(base, ctx)).toEqual({ ok: true, discountPaise: 8000 }));
  it("caps percent discounts", () =>
    expect(
      evaluateOffer(
        o({ benefit: { type: "percent", percent: 50, maxPaise: 5000, appliesTo: "tickets" } }),
        ctx,
      ),
    ).toEqual({ ok: true, discountPaise: 5000 }));
  it("rejects expired, inactive and exhausted offers", () => {
    expect(evaluateOffer(o({ validTo: new Date("2026-01-02") }), ctx)).toMatchObject({
      ok: false,
      code: "expired",
    });
    expect(evaluateOffer(o({ active: false }), ctx)).toMatchObject({ ok: false, code: "inactive" });
    expect(evaluateOffer(o({ usageLimit: 5, usedCount: 5 }), ctx)).toMatchObject({
      ok: false,
      code: "exhausted",
    });
  });
  it("enforces per-user limits", () =>
    expect(evaluateOffer(o({ perUserLimit: 1 }), { ...ctx, priorUses: 1 })).toMatchObject({
      ok: false,
      code: "user_limit",
    }));
  it("enforces days of week", () =>
    expect(evaluateOffer(o({ eligibility: { daysOfWeek: [3] } }), ctx)).toMatchObject({
      ok: false,
      code: "wrong_day",
    }));
  it("enforces time windows", () => {
    expect(evaluateOffer(o({ eligibility: { endMinute: 840 } }), ctx)).toMatchObject({
      ok: false,
      code: "wrong_time",
    });
    expect(evaluateOffer(o({ eligibility: { startMinute: 960 } }), ctx)).toMatchObject({
      ok: false,
      code: "wrong_time",
    });
  });
  it("needs card BIN for bank offers", () => {
    const bank = o({ eligibility: { cardBins: ["411111"] } });
    expect(evaluateOffer(bank, ctx)).toMatchObject({ ok: false, code: "card_required" });
    expect(evaluateOffer(bank, { ...ctx, cardBin: "522222" })).toMatchObject({
      ok: false,
      code: "card_not_eligible",
    });
    expect(evaluateOffer(bank, { ...ctx, cardBin: "411111" })).toMatchObject({ ok: true });
  });
  it("needs an ID declaration for student/senior", () => {
    const st = o({ eligibility: { requiresId: "student" } });
    expect(evaluateOffer(st, ctx)).toMatchObject({ ok: false, code: "id_required" });
    expect(evaluateOffer(st, { ...ctx, idDeclared: "student" })).toMatchObject({ ok: true });
  });
  it("prices classic seats at ₹99", () =>
    expect(
      evaluateOffer(
        o({ benefit: { type: "seat_price", pricePaise: 9900, category: "classic" } }),
        ctx,
      ),
    ).toEqual({ ok: true, discountPaise: 20200 }));
  it("gives every second seat free for BOGO", () => {
    const seats = [
      { category: "recliner" as const, pricePaise: 50000 },
      { category: "recliner" as const, pricePaise: 50000 },
      { category: "recliner" as const, pricePaise: 50000 },
    ];
    expect(
      evaluateOffer(o({ benefit: { type: "bogo", category: "recliner" } }), { ...ctx, seats }),
    ).toEqual({ ok: true, discountPaise: 50000 });
  });
  it("discounts combos and rejects when the combo isn't in the order", () => {
    const combo = o({
      benefit: { type: "fnb_combo", itemSlug: "interval-combo", pricePaise: 24900 },
    });
    expect(evaluateOffer(combo, ctx)).toMatchObject({ ok: false, code: "no_effect" });
    expect(
      evaluateOffer(combo, {
        ...ctx,
        fnb: [{ slug: "interval-combo", label: "c", qty: 2, unitPaise: 42000, totalPaise: 84000 }],
      }),
    ).toEqual({ ok: true, discountPaise: 34200 });
  });
  it("rejects returning customers for first-booking offers", () =>
    expect(
      evaluateOffer(o({ eligibility: { newCustomersOnly: true } }), {
        ...ctx,
        hasPriorBookings: true,
      }),
    ).toMatchObject({ ok: false, code: "new_customers_only" }));
  it("enforces ticket counts", () => {
    expect(evaluateOffer(o({ eligibility: { minTickets: 3 } }), ctx)).toMatchObject({
      ok: false,
      code: "min_tickets",
    });
    expect(evaluateOffer(o({ eligibility: { maxTickets: 1 } }), ctx)).toMatchObject({
      ok: false,
      code: "max_tickets",
    });
  });
});
