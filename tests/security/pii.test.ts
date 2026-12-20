import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { maskPII } from "@/lib/ai/pii";
import { getBotStats } from "@/lib/admin/analytics";
import { searchConversations } from "@/lib/admin/conversations";
import { parseRange } from "@/lib/admin/filters";
import { resetFixtures } from "../helpers/fixtures";

describe("maskPII coverage", () => {
  it("masks the phone formats Indian customers actually type", () => {
    for (const s of [
      "+919876543210",
      "919876543210",
      "09876543210",
      "098765 43210",
      "9876 543 210",
      "98765.43210",
      "९८७६५४३२१०",
      "૯૮૭૬૫૪૩૨૧૦",
    ]) {
      const p = maskPII();
      const out = p.mask(`call ${s} please`);
      expect(out, s).toBe("call [phone 1] please");
      expect(p.unmask(out), s).not.toContain("[phone");
    }
  });

  it("removes lower-case PANs and UPI ids on any handle", () => {
    expect(maskPII().mask("pan abcde1234f upi ravi.k@axisbank or ravi@kotak")).toBe(
      "pan [pan removed] upi [upi removed] or [upi removed]",
    );
    expect(maskPII().mask("mail ravi.k@axisbank.com")).toBe("mail [email 1]");
  });
});

describe("conversation search", () => {
  beforeEach(resetFixtures);

  it("cannot be used to read masked details back one digit at a time", async () => {
    const [c] = await db.insert(schema.conversations).values({ channel: "web" }).returning();
    await db.insert(schema.messages).values({
      conversationId: c.id,
      role: "user",
      content: "my card is 4111 1111 1111 1111 and phone 9876543210",
    });
    for (const q of ["4111 1111", "98765", "9876543210", "card is 4"])
      expect((await searchConversations({ q })).rows, q).toHaveLength(0);
    expect((await searchConversations({ q: "my card" })).rows).toHaveLength(1);
  });

  it("masks customer questions on the analytics dashboard and its export", async () => {
    const [c] = await db.insert(schema.conversations).values({ channel: "web" }).returning();
    await db.insert(schema.messages).values([
      {
        conversationId: c.id,
        role: "user",
        content: "refund to card 4111 1111 1111 1111, call 9876543210",
      },
      { conversationId: c.id, role: "assistant", content: "Sorry?", failed: true },
    ]);
    const stats = await getBotStats(parseRange(new URLSearchParams()));
    const text = JSON.stringify([stats.topQuestions, stats.failedIntents]);
    expect(text).toContain("refund to card");
    expect(text).not.toMatch(/4111|98765/);
  });
});
