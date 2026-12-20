import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { resetFixtures } from "../helpers/fixtures";

let sid = "a".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const { POST } = await import("@/app/api/consent/parent/route");
const send = (phone: string) =>
  POST(
    new Request("http://localhost/api/consent/parent", {
      method: "POST",
      body: JSON.stringify({ action: "send", phone }),
    }),
  );

describe("parent consent OTP", () => {
  beforeEach(async () => {
    await resetFixtures();
    await db.execute(sql`truncate parent_otps, rate_limits`);
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  it("caps codes one address can send to many numbers by rotating sessions", async () => {
    let sent = 0;
    for (let i = 0; i < 30; i++) {
      sid = `${i}`.padStart(32, "b");
      if ((await send(`98765${String(i).padStart(5, "0")}`)).status === 200) sent++;
    }
    expect(sent).toBeLessThanOrEqual(10);
  });
});
