import { describe, expect, it } from "vitest";
import {
  caseRef,
  checklist,
  dayPart,
  dirOf,
  festivalLineup,
  festivalsInOrder,
  FESTIVALS,
  filmTags,
  health,
  kidFriendly,
  underTwoHours,
  worst,
} from "@/lib/catalog/site-rules";

describe("filters", () => {
  it("splits the day into parts", () => {
    expect(dayPart(9 * 60 + 30)).toBe("morning");
    expect(dayPart(12 * 60)).toBe("afternoon");
    expect(dayPart(19 * 60 + 15)).toBe("evening");
    expect(dayPart(22 * 60 + 30)).toBe("night");
  });
  it("knows kid-friendly certificates and short films", () => {
    expect(kidFriendly("U")).toBe(true);
    expect(kidFriendly("UA7+")).toBe(true);
    expect(kidFriendly("UA13+")).toBe(false);
    expect(underTwoHours(119)).toBe(true);
    expect(underTwoHours(120)).toBe(false);
  });
});

describe("filmTags", () => {
  it("tags filling-fast shows, each city's leader and the chain's top three", () => {
    const tags = filmTags([
      { filmId: "a", city: "Surat", occupancy: 0.86, tickets: 90 },
      { filmId: "b", city: "Surat", occupancy: 0.4, tickets: 40 },
      { filmId: "b", city: "Rajkot", occupancy: 1, tickets: 30 },
      { filmId: "c", city: "Rajkot", occupancy: 0.2, tickets: 30 },
      { filmId: "d", city: "Rajkot", occupancy: 0.1, tickets: 5 },
    ]);
    expect(tags.a).toEqual([
      { kind: "booked", percent: 80 },
      { kind: "most_booked", city: "Surat" },
      { kind: "trending" },
    ]);
    expect(tags.b).toEqual([{ kind: "trending" }]);
    expect(tags.c).toEqual([{ kind: "trending" }]);
    expect(tags.d).toBeUndefined();
  });
  it("needs a real lead and enough tickets", () => {
    expect(filmTags([{ filmId: "a", city: "Surat", occupancy: 0.1, tickets: 3 }])).toEqual({});
  });
});

describe("health", () => {
  it("rates failure rates and ignores tiny samples", () => {
    expect(health({ failed: 3, total: 4 })).toBe("ok");
    expect(health({ failed: 1, total: 20 })).toBe("ok");
    expect(health({ failed: 3, total: 20 })).toBe("degraded");
    expect(health({ failed: 8, total: 20 })).toBe("down");
    expect(worst("ok", "degraded")).toBe("degraded");
    expect(worst("ok", "down", "degraded")).toBe("down");
  });
});

describe("festivals", () => {
  const films = [
    { id: "amba", languages: ["Gujarati"], genres: ["Drama"], certificate: "UA7+", rating: 70 },
    { id: "rocky", languages: ["English"], genres: ["Drama"], certificate: "A", rating: 90 },
    { id: "kids", languages: ["English"], genres: ["Animation"], certificate: "U", rating: 60 },
  ];
  it("builds a line-up from language, genre and family rules", () => {
    expect(festivalLineup(FESTIVALS[0], films).map((f) => f.id)).toEqual(["amba", "kids"]);
  });
  it("orders upcoming festivals first", () => {
    expect(festivalsInOrder("2027-02-01").map((f) => f.slug)).toEqual([
      "eid",
      "navratri",
      "diwali",
      "uttarayan",
    ]);
  });
});

describe("checklist and helpers", () => {
  it("adds ID for A films and glasses for 3D", () => {
    expect(checklist({ certificate: "A", format: "3d" })).toEqual([
      "id",
      "glasses",
      "arrive",
      "parking",
    ]);
    expect(checklist({ certificate: "U", format: "2d", hasWheelchairSeat: true })).toEqual([
      "arrive",
      "parking",
      "kids",
      "wheelchair",
    ]);
  });
  it("makes readable references and picks text direction", () => {
    expect(caseRef("LF")).toMatch(/^LF-[A-Z2-9]{6}$/);
    expect(dirOf("ur")).toBe("rtl");
    expect(dirOf("gu")).toBe("ltr");
  });
});
