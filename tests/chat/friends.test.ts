import { beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { holdSeats } from "@/lib/booking/holds";
import { runTurn } from "@/lib/bot/engine";
import { resetFixtures } from "../helpers/fixtures";

let sid = "c".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const polls = await import("@/app/api/chat/polls/route");
const vote = await import("@/app/api/chat/polls/[id]/vote/route");
const plans = await import("@/app/api/chat/plans/route");
const join = await import("@/app/api/chat/plans/[id]/join/route");
const feedback = await import("@/app/api/chat/[conversationId]/feedback/route");

const post = (body: object) =>
  new Request("http://x", { method: "POST", body: JSON.stringify(body) });

let fx: Awaited<ReturnType<typeof resetFixtures>>;
let second: string;

beforeAll(async () => {
  fx = await resetFixtures();
  const [s] = await db
    .insert(schema.shows)
    .values({
      filmId: fx.film.id,
      screenId: fx.screen.id,
      cinemaId: fx.cinema.id,
      startsAt: new Date(Date.now() + 30 * 3600_000),
      endsAt: new Date(Date.now() + 33 * 3600_000),
      language: "Hindi",
      format: "2d",
    })
    .returning();
  second = s.id;
});

describe("watch-party poll", () => {
  it("needs 2–3 upcoming shows", async () => {
    expect((await polls.POST(post({ showIds: [fx.show.id] }))).status).toBe(422);
  });

  it("one vote per browser, changeable, with a leader", async () => {
    const res = await polls.POST(post({ showIds: [fx.show.id, second] }));
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    const ctx = { params: Promise.resolve({ id }) };
    sid = "d".repeat(32);
    await vote.POST(post({ showId: fx.show.id, name: "Riya" }), ctx);
    sid = "e".repeat(32);
    await vote.POST(post({ showId: second }), ctx);
    const r = await vote.POST(post({ showId: fx.show.id }), ctx);
    const poll = (await r.json()) as {
      options: { votes: number }[];
      winner: string;
      myVote: string;
    };
    expect(poll.options.map((o) => o.votes)).toEqual([2, 0]);
    expect(poll.winner).toBe(fx.show.id);
    expect(poll.myVote).toBe(fx.show.id);
    expect((await vote.POST(post({ showId: fx.seats[0].id }), ctx)).status).toBe(422);
  });
});

describe("shared plan", () => {
  it("needs held seats, then friends can join", async () => {
    sid = "f".repeat(32);
    expect((await plans.POST(post({ showId: fx.show.id }))).status).toBe(409);
    await holdSeats({
      showId: fx.show.id,
      seatIds: [fx.seats[2].id, fx.seats[3].id],
      sessionId: sid,
    });
    const res = await plans.POST(post({ showId: fx.show.id, host: "Aarav" }));
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    sid = "9".repeat(32);
    const r = await join.POST(post({ name: "Meera" }), { params: Promise.resolve({ id }) });
    const plan = (await r.json()) as {
      seats: { state: string }[];
      joins: string[];
      joined: boolean;
    };
    expect(plan.seats.map((s) => s.state)).toEqual(["held", "held"]);
    expect(plan.joins).toEqual(["Meera"]);
    expect(plan.joined).toBe(true);
  });
});

describe("answer reports", () => {
  it("stores a thumbs-down with its reason, only for the owner's own answers", async () => {
    sid = "a1".repeat(16);
    let conversationId = "";
    let messageId = "";
    for await (const e of runTurn({ channel: "web", sessionId: sid, message: "hello" })) {
      if (e.type === "meta") conversationId = e.conversationId;
      if (e.type === "done") messageId = e.messageId;
    }
    const ctx = { params: Promise.resolve({ conversationId }) };
    const body = { messageId, rating: "down", reason: "wrong", note: "Price was off" };
    expect((await feedback.POST(post(body), ctx)).status).toBe(200);
    const [row] = await db
      .select()
      .from(schema.chatFeedback)
      .where(eq(schema.chatFeedback.messageId, messageId));
    expect(row).toMatchObject({
      rating: "down",
      reason: "wrong",
      note: "Price was off",
      status: "open",
    });
    sid = "b2".repeat(16);
    expect((await feedback.POST(post(body), ctx)).status).toBe(404);
  });
});
