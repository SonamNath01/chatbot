import { describe, expect, it } from "vitest";
import { ROUTE_ESCALATE_SECONDS, routedTo } from "@/lib/admin/routing";

const team = { priya: ["en", "gu"], ravi: ["en", "hi"] } as Record<string, ("en" | "hi" | "gu")[]>;

describe("language routing", () => {
  it("sends a Gujarati chat to Gujarati speakers first", () => {
    const chat = { language: "gujlish", waitingSeconds: 10 };
    expect(routedTo(chat, "priya", team)).toBe(true);
    expect(routedTo(chat, "ravi", team)).toBe(false);
  });

  it("opens to everyone after the wait limit", () => {
    expect(routedTo({ language: "gu", waitingSeconds: ROUTE_ESCALATE_SECONDS }, "ravi", team)).toBe(
      true,
    );
  });

  it("goes to everyone when nobody speaks the language or no languages are set", () => {
    expect(routedTo({ language: "hi", waitingSeconds: 0 }, "priya", { priya: ["gu"] })).toBe(true);
    expect(routedTo({ language: "en", waitingSeconds: 0 }, "anyone", {})).toBe(true);
  });
});
