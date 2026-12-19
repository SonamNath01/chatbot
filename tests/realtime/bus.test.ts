import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publish, subscribe, type RealtimeEvent } from "@/lib/realtime/bus";

const g = globalThis as unknown as { __rtListener?: unknown };
const event: RealtimeEvent = { type: "inbox", conversationId: "c1", action: "new" };

describe("realtime bus over LISTEN/NOTIFY", () => {
  beforeAll(() => {
    process.env.REALTIME_DISABLED = "0";
  });
  afterAll(() => {
    process.env.REALTIME_DISABLED = "1";
  });

  it("delivers through Postgres and holds the listener only while subscribed", async () => {
    const got: RealtimeEvent[][] = [[], []];
    const offA = await subscribe("inbox", (e) => got[0].push(e));
    const offB = await subscribe("inbox", (e) => got[1].push(e));
    expect(g.__rtListener).toBeDefined();

    await publish("inbox", event);
    await expect.poll(() => got[1].length).toBe(1);
    expect(got[0]).toEqual([event]);

    offA();
    offA();
    expect(g.__rtListener).toBeDefined();
    offB();
    expect(g.__rtListener).toBeUndefined();

    const offC = await subscribe("inbox", () => {});
    expect(g.__rtListener).toBeDefined();
    offC();
    expect(g.__rtListener).toBeUndefined();
  });
});
