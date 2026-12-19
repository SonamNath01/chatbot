import { describe, expect, it } from "vitest";
import { expandBulk, parseTimes } from "@/lib/admin/schedule";

const everyMinute = Array.from(
  { length: 1440 },
  (_, i) => `${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`,
).join(" ");

describe("bulk show creation", () => {
  it("stops expanding once the batch passes the cap", () => {
    const started = Date.now();
    const slots = expandBulk({
      fromKey: "2030-01-01",
      toKey: "2030-03-04",
      days: [],
      times: parseTimes(everyMinute).times,
      screenIds: Array.from({ length: 30 }, (_, i) => `screen-${i}`),
      runtimeMin: 120,
      max: 600,
    });
    expect(slots.length).toBeLessThanOrEqual(630);
    expect(Date.now() - started).toBeLessThan(500);
  });
});
