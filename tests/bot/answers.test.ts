import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { runTurn } from "@/lib/bot/engine";
import { planOf } from "@/lib/bot/plan";
import { parseCount, parseMoney } from "@/lib/bot/parse";
import { cardMessages } from "@/lib/whatsapp/payloads";
import type { ChatPlan } from "@/lib/types";
import { bookByButtons, chat, setup, type Fx } from "./helpers";

let fx: Fx;
beforeEach(async () => {
  fx = await setup();
  await db
    .update(schema.films)
    .set({ cast: [{ name: "Asha Parekh", role: "Lead" }], rating: 74 })
    .where(eq(schema.films.id, fx.film.id));
});

async function planFor(...messages: string[]) {
  const sessionId = `plan-${Math.random()}`;
  let conversationId: string | undefined;
  let plan: ChatPlan | undefined;
  for (const message of messages) {
    const types: string[] = [];
    for await (const e of runTurn({ channel: "web", sessionId, conversationId, message })) {
      types.push(e.type);
      if (e.type === "meta") conversationId = e.conversationId;
      if (e.type === "plan") plan = e.plan;
    }
    expect(types.filter((x) => x === "plan")).toHaveLength(1);
    expect(types.indexOf("plan")).toBeLessThan(types.indexOf("done"));
  }
  return plan!;
}

describe("answers before selling", () => {
  it.each([
    ["who is in Test Film?", /Asha Parekh/],
    ["is Test Film good?", /7\.4 out of 10/],
    ["how long is Test Film?", /2h 0m/],
    ["what time does Test Film end?", /should end around/],
    ["is Test Film in 3D?", /playing in 2D\. Language: Hindi/],
  ])("%s", async (q, expected) => {
    const c = chat();
    const t = await c.say(q);
    expect(t.text).toMatch(expected);
    expect(c.card("film_info").film.title).toBe("Test Film");
  });

  it("shows films with bookable times without asking for a city first", async () => {
    const c = chat();
    await c.say("what should I watch?");
    const times = c.card("films").films[0].times!;
    expect(times.map((x) => x.id)).toContain(fx.night.id);
    const t = await c.say(`/show ${fx.night.id}`);
    expect(t.text).toMatch(/How many tickets/);
  });

  it("finds films by actor and forgives a misspelled title", async () => {
    const c = chat();
    expect((await c.say("movies with asha parekh")).text).toMatch(/Asha Parekh/);
    await db
      .update(schema.films)
      .set({ title: "Interstellar" })
      .where(eq(schema.films.id, fx.film.id));
    expect((await planFor("intersteller tomorrow for 2")).film?.title).toBe("Interstellar");
  });

  it("doesn't mistake 'raat' and a city for a film title", async () => {
    await db
      .update(schema.films)
      .set({ title: "Hasya Raat: Gujarati stand-up night" })
      .where(eq(schema.films.id, fx.film.id));
    expect((await planFor("आज रात सूरत में दो रिक्लाइनर")).film).toBeUndefined();
    expect((await planFor("hasya rat tomorrow for 2")).film?.title).toMatch(/Hasya Raat/);
  });

  it("answers prices, gift cards and lost property with their own cards", async () => {
    const c = chat();
    await c.say("how much do tickets cost?");
    expect(c.card("prices").rows).toContainEqual(
      expect.objectContaining({ category: "prime", fromPaise: 30000, toPaise: 30000 }),
    );
    expect((await c.say("how much are tickets tomorrow?")).text).toMatch(/seat for tomorrow/);
    await c.say("gift card balance");
    expect(c.card("links").links[0].href).toBe("/en/gift-cards");
    await c.say("I lost my wallet in the cinema");
    expect(c.card("links").links[0].href).toBe("/en/lost-found");
  });

  it("says plainly that it is an AI, and when it doesn't know", async () => {
    expect((await chat().say("are you a robot?")).text).toMatch(/AI assistant, not a person/);
    const t = await chat().say("is the hall air conditioned?");
    expect(t.text).toMatch(/don't have an answer/);
    expect(t.replies.map((r) => r.label)).toContain("Talk to a person");
  });

  it("treats 'ok' as an answer, not a film search", async () => {
    expect((await chat().say("ok")).cards).toEqual([]);
    const c = chat();
    await c.say("Test Film in Ahmedabad tomorrow");
    await c.say("ok");
    expect(c.card("showtimes").groups.length).toBeGreaterThan(0);
  });

  it("points to the reminder for a film that isn't out", async () => {
    await db
      .update(schema.films)
      .set({ status: "coming_soon", releaseDate: "2099-01-01" })
      .where(eq(schema.films.id, fx.film.id));
    const c = chat();
    expect((await c.say("Test Film")).text).toMatch(/opens on 1 January 2099/);
    await c.say("remind me when it opens");
    expect(c.card("links").links[0].href).toBe("/en/movies/test-film");
  });

  it("keeps cancelling a booking apart from asking about the policy", async () => {
    await db.insert(schema.faqs).values({
      topic: "cancellation",
      keywords: ["refund policy"],
      question: { en: "Can I cancel?", hi: "क", gu: "ક" },
      answer: { en: "Up to 4 hours before.", hi: "4 घंटे", gu: "4 કલાક" },
    });
    expect((await chat().say("what is the refund policy?")).text).toBe("Up to 4 hours before.");
    expect((await chat().say("રિફંડ પોલિસી શું છે?")).text).toBe("4 કલાક");
    expect((await chat().say("cancel my ticket please")).text).toMatch(/booking ID/);
  });
});

describe("the ticket", () => {
  it("fills in as the guest talks and survives a change of one part", async () => {
    const said = "2 tickets for Test Film tomorrow";
    expect(await planFor(said)).toMatchObject({ film: { title: "Test Film" }, count: 2 });
    const show = `/show ${fx.night.id}`;
    expect(await planFor(said, show)).toMatchObject({ showId: fx.night.id, count: 2 });
    const changed = await planFor(said, show, "/change film");
    expect(changed.film).toBeUndefined();
    expect(changed).toMatchObject({ count: 2, city: "Ahmedabad" });
    const recount = await planFor(said, show, "/change count");
    expect(recount.count).toBeUndefined();
    expect(recount.showId).toBe(fx.night.id);
  });

  it("drops a film the guest only asked about when they look for another", async () => {
    expect((await planFor("who is in Test Film?")).film?.title).toBe("Test Film");
    expect((await planFor("who is in Test Film?", "what else is showing?")).film).toBeUndefined();
  });

  it("says payments are down instead of asking for seats again", async () => {
    vi.stubEnv("ALLOW_TEST_GATEWAY", "0");
    try {
      const c = chat();
      await expect(bookByButtons(c, fx)).rejects.toThrow();
      expect(c.last.text).toMatch(/Online payments aren't working/);
      expect((await c.ctx()).ctx.showId).toBe(fx.show.id);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("is put away once the booking is paid", async () => {
    const c = chat();
    await bookByButtons(c, fx);
    const { ctx } = await c.ctx();
    expect(await planOf(ctx, c.sessionId!, "en")).toEqual({});
    expect(ctx.lastBookingId).toBeTruthy();
  });

  it("knows a film by its short name in Hindi and Gujarati", async () => {
    await db
      .update(schema.films)
      .set({
        title: "Dune: Part Three",
        titleLocal: { hi: "ड्यून: पार्ट थ्री" },
      })
      .where(eq(schema.films.id, fx.film.id));
    expect((await chat().say("ड्यून में कौन है?")).text).toMatch(/Asha Parekh/);
    expect((await chat().say("ડ્યુનમાં કોણ છે?")).text).toMatch(/Asha Parekh/);
  });

  it("is empty until something is settled", async () => {
    expect(await planFor("hi")).toEqual({});
  });
});

describe("WhatsApp", () => {
  it("writes the new cards as plain messages", () => {
    const o = { language: "en" as const, baseUrl: "https://max.test" };
    const body = (card: Parameters<typeof cardMessages>[0]) =>
      JSON.stringify(cardMessages(card, o));
    expect(
      body({ kind: "links", links: [{ label: "Gift cards", href: "/en/gift-cards" }] }),
    ).toContain("https://max.test/en/gift-cards");
    const rows = [
      { place: "Surat", category: "prime" as const, fromPaise: 20000, toPaise: 30000 },
      { place: "Surat", category: "classic" as const, fromPaise: 15000, toPaise: 15000 },
    ];
    expect(body({ kind: "prices", rows })).toContain("Surat · Prime: *₹200–₹300*");
    expect(body({ kind: "prices", rows })).toContain("Surat · Classic: *₹150*");
  });
});

describe("numbers", () => {
  it("doesn't read English 'do' or part of a word as an amount", () => {
    expect(parseCount("how much do tickets cost?")).toBeNull();
    expect(parseCount("do ticket chahiye")).toBe(2);
    expect(parseCount("me and my wife")).toBe(2);
    expect(parseCount("आज शाम सूरत में दो रिक्लाइनर")).toBe(2);
    expect(parseCount("આજે રાત્રે સુરતમાં બે રિક્લાઇનર")).toBe(2);
    expect(parseCount("2 kids and 2 adults")).toBe(4);
    expect(parseMoney("something funny")).toBeNull();
    expect(parseMoney("paanch sau rupaye")).toBe(50000);
  });
});
