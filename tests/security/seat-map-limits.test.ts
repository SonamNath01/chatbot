import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { GET as live } from "@/app/api/shows/[showId]/live/route";
import { GET as seats } from "@/app/api/shows/[showId]/seats/route";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": "s".repeat(32) }),
  cookies: async () => ({ get: () => undefined }),
}));

const exhaust = (bucket: string, windowSec: number, count: number) =>
  db.execute(sql`
    insert into rate_limits (key, window_start, count)
    values (${`${bucket}:local`}, ${new Date(Math.floor(Date.now() / (windowSec * 1000)) * windowSec * 1000).toISOString()}, ${count})
    on conflict (key, window_start) do update set count = excluded.count`);
const ctx = (showId: string) => ({ params: Promise.resolve({ showId }) });
const req = () => new Request("http://localhost/x");

describe("public seat map endpoints", () => {
  let showId = "";
  beforeEach(async () => {
    showId = (await resetFixtures()).show.id;
    await db.execute(sql`delete from rate_limits where key like 'seat-%'`);
  });

  it("refuse a malformed show id without touching the database", async () => {
    expect((await seats(req(), ctx("nope"))).status).toBe(404);
  });

  it("are rate-limited per IP", async () => {
    expect((await seats(req(), ctx(showId))).status).toBe(200);
    await exhaust("seat-map-ip", 60, 240);
    expect((await seats(req(), ctx(showId))).status).toBe(429);
    await exhaust("seat-live-ip", 60, 60);
    expect((await live(req(), ctx(showId))).status).toBe(429);
  });
});
