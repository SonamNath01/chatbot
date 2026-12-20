import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { resetFixtures } from "../helpers/fixtures";

let sid = "c".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const vote = await import("@/app/api/chat/polls/[id]/vote/route");
const post = (body: object) =>
  new Request("http://x", { method: "POST", body: JSON.stringify(body) });

describe("watch-party polls", () => {
  let pollId = "";
  let showId = "";
  beforeAll(async () => {
    const fx = await resetFixtures();
    showId = fx.show.id;
    pollId = "abcdef123456";
    await db.insert(schema.watchPolls).values({
      id: pollId,
      showIds: [fx.show.id, crypto.randomUUID()],
      sessionId: sid,
      closesAt: new Date(Date.now() + 3600_000),
    });
  });

  it("can't be stuffed by clearing cookies between votes", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 60; i++) {
      sid = i.toString(16).padStart(32, "0");
      const res = await vote.POST(post({ showId }), { params: Promise.resolve({ id: pollId }) });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});
