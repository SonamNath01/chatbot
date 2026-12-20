import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { getReplay, searchConversations, snippet } from "@/lib/admin/conversations";
import { resetFixtures } from "../helpers/fixtures";

beforeEach(resetFixtures);

describe("conversation search", () => {
  it("finds chats by wording and masks personal details in results and replays", async () => {
    const [c] = await db
      .insert(schema.conversations)
      .values({ channel: "web", language: "hi" })
      .returning();
    await db.insert(schema.messages).values([
      {
        conversationId: c.id,
        role: "user",
        content: "Refund for my booking please, call 98765 43210",
      },
      {
        conversationId: c.id,
        role: "assistant",
        content: "Sure.",
        toolCalls: [
          {
            name: "find_booking",
            args: { phone: "9876543210" },
            ok: true,
            ms: 12,
            result: { found: true, phone: "9876543210" },
          },
        ],
      },
    ]);
    const other = await db.insert(schema.conversations).values({ channel: "whatsapp" }).returning();
    await db
      .insert(schema.messages)
      .values({ conversationId: other[0].id, role: "user", content: "parking?" });

    const r = await searchConversations({ q: "refund" });
    expect(r.rows.map((x) => x.id)).toEqual([c.id]);
    expect(r.rows[0].hit).toContain("Refund");
    expect(JSON.stringify(r)).not.toContain("98765");

    expect((await searchConversations({ q: "50%_" })).rows).toHaveLength(0);
    expect((await searchConversations({ channel: "whatsapp" })).rows).toHaveLength(1);
    expect((await searchConversations({ language: "hi" })).rows[0].id).toBe(c.id);

    const replay = (await getReplay(c.id))!;
    expect(replay.steps).toHaveLength(2);
    expect(replay.steps[1].tools[0]).toMatchObject({
      name: "find_booking",
      args: { phone: "[phone 1]" },
      result: { found: true, phone: "[phone 1]" },
    });
    expect(JSON.stringify(replay)).not.toContain("9876543210");
  });

  it("cuts a snippet around the match", () => {
    const long = `${"a".repeat(200)} needle ${"b".repeat(200)}`;
    const s = snippet(long, "needle", 10);
    expect(s).toBe(`…${"a".repeat(9)} needle ${"b".repeat(9)}…`);
  });
});
