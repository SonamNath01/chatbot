import { describe, expect, it } from "vitest";
import { dayMonth, inr, time12 } from "@/lib/catalog/format";
import { haversineKm, leaveBy, travelMinutes } from "@/lib/catalog/geo";

describe("Indian formats", () => {
  const d = new Date("2026-12-20T14:30:00Z");
  it("formats money, date and time the Indian way", () => {
    expect(inr(125000)).toBe("₹1,250");
    expect(inr(12345678)).toBe("₹1,23,456.78");
    expect(dayMonth(d)).toBe("20 Dec");
    expect(dayMonth("2026-12-20")).toBe("20 Dec");
    expect(time12(d)).toBe("8:00 pm");
  });
  it("keeps Latin digits and Indian order in Hindi and Gujarati", () => {
    expect(dayMonth(d, "hi")).toMatch(/^20 /);
    expect(dayMonth(d, "gu")).toMatch(/^20 /);
  });
});

describe("distance and travel", () => {
  const amd = { lat: 23.0396, lng: 72.5037 };
  const srt = { lat: 21.1418, lng: 72.7709 };
  it("measures great-circle distance", () => {
    expect(haversineKm(amd, amd)).toBe(0);
    expect(Math.round(haversineKm(amd, srt))).toBe(213);
  });
  it("estimates travel and when to leave", () => {
    expect(travelMinutes(0)).toBe(10);
    expect(travelMinutes(11)).toBe(49);
    const show = new Date("2026-12-20T14:30:00Z");
    expect(leaveBy(show, 11).toISOString()).toBe("2026-12-20T13:21:00.000Z");
  });
});
