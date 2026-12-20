import { describe, expect, it } from "vitest";
import { istDayOfWeek, istMinuteOfDay, toIST } from "@/lib/time";

describe("IST helpers", () => {
  it("match the time-zone database across a year", () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 7_919_000) {
      const z = toIST(new Date(t));
      expect(istDayOfWeek(new Date(t))).toBe(z.getDay());
      expect(istMinuteOfDay(new Date(t))).toBe(z.getHours() * 60 + z.getMinutes());
    }
  });
});
