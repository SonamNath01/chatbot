import { describe, expect, it } from "vitest";
import { fromIST } from "@/lib/time";
import { clashingIds, expandBulk, findClashes, overlaps, parseTimes, showEndsAt } from "./schedule";

const slot = (id: string, screenId: string, time: string, runtimeMin = 120) => {
  const startsAt = fromIST("2026-12-21", time);
  return { id, screenId, startsAt, endsAt: showEndsAt(startsAt, runtimeMin) };
};

describe("clash detection", () => {
  it("flags overlap on the same screen only", () => {
    expect(overlaps(slot("a", "s1", "10:00"), slot("b", "s1", "11:00"))).toBe(true);
    expect(overlaps(slot("a", "s1", "10:00"), slot("b", "s2", "11:00"))).toBe(false);
  });

  it("needs the turnaround gap after the previous show ends", () => {
    const first = slot("a", "s1", "10:00", 95);
    expect(first.endsAt.toISOString()).toBe(fromIST("2026-12-21", "12:00").toISOString());
    expect(overlaps(first, slot("b", "s1", "12:10"))).toBe(true);
    expect(overlaps(first, slot("b", "s1", "12:15"))).toBe(false);
    expect(overlaps(first, slot("b", "s1", "12:10"), 0)).toBe(false);
  });

  it("never clashes a show with itself (editing)", () => {
    const a = slot("a", "s1", "10:00");
    expect(overlaps(a, { ...a })).toBe(false);
  });

  it("checks proposed slots against existing ones and each other", () => {
    const existing = [slot("x", "s1", "10:00")];
    const res = findClashes(
      [slot("p1", "s1", "11:00"), slot("p2", "s2", "14:00"), slot("p3", "s2", "15:00")],
      existing,
    );
    expect(res.map((r) => r.with.map((w) => w.id))).toEqual([["x"], [], ["p2"]]);
  });

  it("collects every clashing id in a day", () => {
    const ids = clashingIds([
      slot("a", "s1", "10:00"),
      slot("b", "s1", "11:30"),
      slot("c", "s1", "18:00"),
      slot("d", "s2", "10:30"),
    ]);
    expect([...ids].sort()).toEqual(["a", "b"]);
  });
});

describe("bulk create", () => {
  it("parses loose time lists", () => {
    expect(parseTimes("10:00, 1:30pm 17.00; 21:00 10:00")).toEqual({
      times: ["10:00", "13:30", "17:00", "21:00"],
      invalid: [],
    });
    expect(parseTimes("25:00, noon, 13pm, 9am").invalid).toEqual(["25:00", "noon", "13pm"]);
    expect(parseTimes("00:30, 22:00").times).toEqual(["22:00", "00:30"]);
  });

  it("expands every day this week at four times", () => {
    const out = expandBulk({
      fromKey: "2026-12-21",
      toKey: "2026-12-27",
      days: [],
      times: ["10:00", "13:30", "17:00", "21:00"],
      screenIds: ["s1"],
      runtimeMin: 120,
    });
    expect(out).toHaveLength(28);
    expect(out[0].startsAt.toISOString()).toBe("2026-12-21T04:30:00.000Z");
    expect(out[27].businessDay).toBe("2026-12-27");
    expect(out[27].endsAt.getTime() - out[27].startsAt.getTime()).toBe(145 * 60_000);
  });

  it("filters by weekday and fans out across screens", () => {
    const out = expandBulk({
      fromKey: "2026-12-21",
      toKey: "2026-12-27",
      days: [6, 0],
      times: ["18:00"],
      screenIds: ["s1", "s2"],
      runtimeMin: 100,
    });
    expect(out.map((o) => `${o.businessDay}/${o.screenId}`)).toEqual([
      "2026-12-26/s1",
      "2026-12-26/s2",
      "2026-12-27/s1",
      "2026-12-27/s2",
    ]);
  });

  it("rolls late shows onto the next calendar date", () => {
    const [late] = expandBulk({
      fromKey: "2026-12-31",
      toKey: "2026-12-31",
      days: [],
      times: ["00:30"],
      screenIds: ["s1"],
      runtimeMin: 90,
    });
    expect(late.businessDay).toBe("2026-12-31");
    expect(late.startsAt.toISOString()).toBe(fromIST("2027-01-01", "00:30").toISOString());
  });
});
