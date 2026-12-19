import { describe, expect, it } from "vitest";
import { foldKey, matchScore } from "./search";

describe("multilingual search", () => {
  it("matches Hinglish spelling variants", () => {
    expect(matchScore("pyar", ["Pyaar Ka Interval"])).toBeGreaterThan(0.7);
    expect(matchScore("chhelo stashan", ["Chhello Station"])).toBeGreaterThan(0.55);
  });
  it("matches Devanagari and Gujarati script", () => {
    expect(matchScore("प्यार", ["Pyaar Ka Interval"])).toBeGreaterThan(0.7);
    expect(matchScore("કેસૂડો", ["Kesudo"])).toBeGreaterThan(0.7);
  });
  it("tolerates typos", () => expect(matchScore("lohe ka sheher", ["Lohe Ka Shehar"])).toBeGreaterThan(0.6));
  it("does not match unrelated titles", () => expect(matchScore("salt", ["Garbo Raat"])).toBeLessThan(0.55));
  it("folds keys consistently", () => expect(foldKey("Pyaar")).toBe(foldKey("pyar")));
});
