import { describe, expect, it } from "vitest";
import films from "../../../scripts/films.snapshot.json";
import { filmScore, foldKey, matchScore, SEARCH_THRESHOLD } from "./search";

const top = (q: string) =>
  films
    .map((f) => ({ title: f.title, score: filmScore(q, f) }))
    .filter((r) => r.score >= SEARCH_THRESHOLD)
    .sort((a, b) => b.score - a.score)[0]?.title;

describe("multilingual search", () => {
  it("matches Hinglish spelling variants", () => {
    expect(matchScore("pyar", ["Pyaar Ka Punchnama"])).toBeGreaterThan(0.7);
    expect(matchScore("golmal", ["Golmaal 5"])).toBeGreaterThan(0.7);
  });
  it("matches Devanagari and Gujarati script", () => {
    expect(matchScore("रामायण", ["Ramayana: Rise of a Legend"])).toBeGreaterThan(0.7);
    expect(matchScore("અંબા", ["Amba"])).toBeGreaterThan(0.7);
  });
  it("tolerates typos", () =>
    expect(matchScore("hunger gams", ["The Hunger Games: Sunrise on the Reaping"])).toBeGreaterThan(
      0.6,
    ));
  it("does not match unrelated titles", () =>
    expect(matchScore("dune", ["Golmaal 5"])).toBeLessThan(0.55));
  it("folds keys consistently", () => expect(foldKey("Pyaar")).toBe(foldKey("pyar")));
});

describe("search over the real film snapshot", () => {
  it.each([
    ["ramayan", "Ramayana: Rise of a Legend"],
    ["रामायण", "Ramayana: Rise of a Legend"],
    ["ड्यून", "Dune: Part Three"],
    ["dune 3", "Dune: Part Three"],
    ["avenjers", "Avengers: Doomsday"],
    ["kang dynasty", "Avengers: Doomsday"],
    ["અંબા", "Amba"],
    ["गोलमाल", "Golmaal 5"],
    ["ye prem mol liya", "Yeh Prem Mol Liya"],
    ["matrubhumi", "Maatrubhumi: May War Rest in Peace"],
    ["godzila", "Godzilla Minus Zero"],
    ["dhanush 55", "O.M: Operation Mole"],
    ["intersteller", "Interstellar"],
  ])("%s → %s", (q, title) => expect(top(q)).toBe(title));

  it("finds every film by its own title, local-script titles and a one-letter typo", () => {
    for (const f of films) {
      expect(top(f.title), f.title).toBe(f.title);
      for (const local of Object.values(f.titleLocal)) expect(top(local), local).toBe(f.title);
      if (f.title.length >= 6) {
        const typo = f.title.slice(0, 2) + f.title.slice(3);
        expect(top(typo), typo).toBe(f.title);
      }
    }
  });
});
