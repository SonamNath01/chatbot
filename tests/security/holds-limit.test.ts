import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { db } from "@/db";

let sid = 0;
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ "x-ivl-sid": String(++sid).padStart(32, "0"), "x-real-ip": "203.0.113.7" }),
  cookies: async () => ({ get: () => undefined }),
}));

const { POST } = await import("@/app/api/holds/route");

describe("seat hold limits", () => {
  afterAll(() => {
    vi.useRealTimers();
    delete process.env.VERCEL;
  });

  it("caps hold requests per IP even when every request brings a fresh session", async () => {
    process.env.VERCEL = "1";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Math.floor(Date.now() / 60_000) * 60_000 + 1000);
    await db.execute(sql`delete from rate_limits where key like 'holds%'`);
    const hold = () =>
      POST(new Request("http://localhost/api/holds", { method: "POST", body: "{}" }));
    for (let i = 0; i < 120; i++) expect((await hold()).status).toBe(422);
    expect((await hold()).status).toBe(429);
  });
});
