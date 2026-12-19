import { beforeAll, describe, expect, it, vi } from "vitest";
import { runTurn } from "@/lib/bot/engine";
import type { ChatStreamEvent } from "@/lib/types";
import { resetFixtures } from "../helpers/fixtures";

let sid = "a".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const history = await import("@/app/api/chat/[conversationId]/route");
const reset = await import("@/app/api/chat/[conversationId]/reset/route");
const handoff = await import("@/app/api/chat/[conversationId]/handoff/route");

async function turn(sessionId: string, message: string, conversationId?: string) {
  const out: ChatStreamEvent[] = [];
  for await (const e of runTurn({ channel: "web", sessionId, conversationId, message }))
    out.push(e);
  return out;
}
const convId = (events: ChatStreamEvent[]) =>
  (events.find((e) => e.type === "meta") as { conversationId: string }).conversationId;

describe("chat conversations", () => {
  let mine = "";
  beforeAll(async () => {
    await resetFixtures();
    mine = convId(await turn("a".repeat(32), "hi, my booking is IVSECRET"));
  });

  it("another session can't read, reset or hand off someone else's chat", async () => {
    sid = "b".repeat(32);
    const ctx = { params: Promise.resolve({ conversationId: mine }) };
    expect((await history.GET(new Request("http://x"), ctx)).status).toBe(404);
    expect((await reset.POST(new Request("http://x", { method: "POST" }), ctx)).status).toBe(404);
    expect(
      (await handoff.POST(new Request("http://x", { method: "POST", body: "{}" }), ctx)).status,
    ).toBe(404);
    sid = "a".repeat(32);
    expect((await history.GET(new Request("http://x"), ctx)).status).toBe(200);
  });

  it("posting into someone else's conversation id starts a fresh one", async () => {
    const events = await turn("b".repeat(32), "what did I say?", mine);
    expect(convId(events)).not.toBe(mine);
    expect(JSON.stringify(events)).not.toContain("IVSECRET");
  });
});
