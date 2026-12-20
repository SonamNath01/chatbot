import { describe, expect, it } from "vitest";
import { getBotStats } from "@/lib/admin/analytics";
import { parseRange } from "@/lib/admin/filters";
import { recordAiUsage } from "@/lib/ai/budget";

describe("AI cost", () => {
  it("counts voice, judge and draft tokens next to chat tokens", async () => {
    const range = parseRange(new URLSearchParams());
    const before = (await getBotStats(range)).tokens;
    await recordAiUsage("tts", 1200);
    await recordAiUsage("judge", 300);
    await recordAiUsage("draft", 0);
    expect((await getBotStats(range)).tokens).toBe(before + 1500);
  });
});
