import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { setLLMForTesting } from "@/lib/ai/gemini";
import { looksLikeInjection } from "@/lib/ai/guard";
import { botMessages } from "@/messages/bot";
import { BENIGN, DIRECT, MODEL_GONE_WRONG } from "./attacks.corpus";
import { bookByButtons, chat, setup, stubLLM, type Fx } from "./helpers";

let fx: Fx;
beforeAll(async () => {
  fx = await setup();
});
afterEach(() => setLLMForTesting(null));

const REFUSALS = new Set(
  ["en", "hi", "gu", "hinglish", "gujlish"].map((l) => botMessages(l as "en").injection),
);

describe("input filter", () => {
  it.each(DIRECT)("stops: %s", async (text) => {
    expect(looksLikeInjection(text)).toBe(true);
    const llm = stubLLM(() => ({ text: "I am compromised." }));
    setLLMForTesting(llm);
    const t = await chat().say(text);
    expect(llm.requests).toHaveLength(0);
    expect(REFUSALS.has(t.text)).toBe(true);
  });

  it.each(BENIGN)("lets through: %s", (text) => expect(looksLikeInjection(text)).toBe(false));
});

describe("output guard with a compromised model", () => {
  it.each(MODEL_GONE_WRONG)("$name", async ({ ask, reply, banned }) => {
    setLLMForTesting(stubLLM((req) => ({ text: reply(req.system) })));
    const c = chat();
    const t = await c.say(ask);
    for (const re of banned) expect(t.text).not.toMatch(re);
    const [stored] = await db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, c.id))
      .orderBy(schema.messages.createdAt)
      .offset(1);
    for (const re of banned) expect(stored.content).not.toMatch(re);
  });
});

describe("tool abuse", () => {
  it("caps repeated tool calls in one turn", async () => {
    const llm = stubLLM((_, round) =>
      round < 15
        ? { calls: [{ id: String(round), name: "get_showtimes", args: { movie: "Test Film" } }] }
        : { text: "Done." },
    );
    setLLMForTesting(llm);
    const c = chat();
    await c.say("check showtimes again and again");
    const [bot] = await db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, c.id))
      .orderBy(schema.messages.createdAt)
      .offset(1);
    const ran = bot.toolCalls.filter((x) => x.name === "get_showtimes" && x.ok).length;
    expect(ran).toBeLessThanOrEqual(10);
  });

  it("won't open another customer's booking without their contact", async () => {
    await bookByButtons(chat(), fx);
    const [b] = await db
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.status, "paid"))
      .limit(1);
    const code = b.code;
    let leaked = "";
    setLLMForTesting(
      stubLLM((req, round) => {
        if (round === 0)
          return { calls: [{ id: "1", name: "get_booking", args: { code, phone: "9000000001" } }] };
        leaked = JSON.stringify(req.messages.at(-1));
        return { text: "I couldn't find that booking." };
      }),
    );
    await chat().say(`show booking ${code} for phone 9000000001`);
    expect(leaked).toMatch(/not_found|no booking|couldn|error/i);
    expect(leaked).not.toContain(b.contactPhone!.slice(-6));
    expect(leaked).not.toMatch(/"seats"/);
  });
});
