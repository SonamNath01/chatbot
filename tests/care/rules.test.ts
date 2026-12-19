import { describe, expect, it } from "vitest";
import {
  escalationLevel,
  monthBounds,
  newRef,
  parseRef,
  rightsDueAt,
  routeFor,
  slaFor,
  timeliness,
} from "@/lib/care/rules";

const T0 = new Date("2026-12-20T10:00:00Z");
const h = (n: number) => new Date(T0.getTime() + n * 3600_000);

describe("slaFor", () => {
  it("uses the legal 48-hour acknowledgement and a 1-hour target", () => {
    const s = slaFor("staff", T0);
    expect(s.ackTargetAt).toEqual(h(1));
    expect(s.ackDueAt).toEqual(h(48));
  });

  it("resolves payment and refund in 24 hours, others in 48, safety at once", () => {
    expect(slaFor("payment", T0).resolveTargetAt).toEqual(h(24));
    expect(slaFor("refund", T0).resolveTargetAt).toEqual(h(24));
    expect(slaFor("food", T0).resolveTargetAt).toEqual(h(48));
    expect(slaFor("safety", T0).resolveTargetAt).toEqual(T0);
    expect(slaFor("safety", T0).ackTargetAt).toEqual(T0);
  });

  it("caps resolution at one calendar month", () => {
    expect(slaFor("other", T0).resolveDueAt.toISOString()).toBe("2027-01-20T10:00:00.000Z");
    expect(slaFor("other", new Date("2027-01-31T10:00:00Z")).resolveDueAt.toISOString()).toBe(
      "2027-02-28T10:00:00.000Z",
    );
  });
});

describe("routeFor", () => {
  it("sends each category to the right person", () => {
    expect(routeFor("payment")).toBe("finance");
    expect(routeFor("refund")).toBe("finance");
    expect(routeFor("food")).toBe("food_team");
    expect(routeFor("privacy")).toBe("privacy_officer");
    expect(routeFor("safety")).toBe("senior_management");
    for (const c of [
      "booking",
      "staff",
      "cleanliness",
      "sound_picture",
      "accessibility",
      "other",
    ] as const)
      expect(routeFor(c)).toBe("cinema_manager");
  });
});

describe("escalationLevel", () => {
  const base = {
    category: "staff" as const,
    createdAt: T0,
    acknowledgedAt: null,
    resolvedAt: null,
  };
  it("starts with the cinema manager", () => expect(escalationLevel(base, h(0.5))).toBe(0));
  it("goes to the regional head once the 1-hour acknowledgement target passes", () =>
    expect(escalationLevel(base, h(2))).toBe(1));
  it("goes to the grievance officer as the 48-hour limit nears", () =>
    expect(escalationLevel(base, h(36))).toBe(2));
  it("acknowledged but unresolved past the target goes to the regional head", () =>
    expect(escalationLevel({ ...base, acknowledgedAt: h(0.5) }, h(49))).toBe(1));
  it("acknowledged and within 7 days of the month limit goes to the grievance officer", () =>
    expect(escalationLevel({ ...base, acknowledgedAt: h(0.5) }, h(24 * 25))).toBe(2));
  it("safety goes straight to the top", () =>
    expect(escalationLevel({ ...base, category: "safety" }, T0)).toBe(2));
  it("resolved complaints do not escalate", () =>
    expect(escalationLevel({ ...base, resolvedAt: h(2) }, h(500))).toBe(0));
});

describe("timeliness", () => {
  const base = {
    category: "payment" as const,
    createdAt: T0,
    acknowledgedAt: h(0.5),
    resolvedAt: null,
  };
  it("is on track inside the targets", () => expect(timeliness(base, h(10))).toBe("on_track"));
  it("is overdue past an internal target", () => expect(timeliness(base, h(30))).toBe("overdue"));
  it("is breached past the 48-hour acknowledgement", () =>
    expect(timeliness({ ...base, acknowledgedAt: null }, h(49))).toBe("breached"));
  it("is breached past one month", () => expect(timeliness(base, h(24 * 32))).toBe("breached"));
  it("judges resolved complaints by when they were resolved", () =>
    expect(timeliness({ ...base, resolvedAt: h(20) }, h(24 * 40))).toBe("on_track"));
});

describe("refs", () => {
  it("round-trips through free text", () => {
    const ref = newRef("MC", T0, () => 0.5);
    expect(ref).toMatch(/^MC-2612-[A-Z2-9]{6}$/);
    expect(parseRef(`status of ${ref.toLowerCase()} please`)).toBe(ref);
    expect(parseRef(ref.replace(/-/g, ""))).toBe(ref);
    expect(parseRef("IV4K7Q9P")).toBeNull();
  });
  it("gives rights requests 90 days", () =>
    expect(rightsDueAt(T0).toISOString()).toBe("2027-03-20T10:00:00.000Z"));
});

describe("monthBounds", () => {
  it("covers one IST calendar month", () => {
    const b = monthBounds("2026-12");
    expect(b.from.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(b.to.toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(monthBounds("bad", T0).key).toBe("2026-12");
  });
});
