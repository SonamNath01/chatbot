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

describe("consent log", () => {
  it("is append-only in the database, not just in code", async () => {
    const { recordConsent } = await import("@/lib/care/consent");
    const refused = (q: ReturnType<typeof sql>) =>
      db.execute(q).then(
        () => "allowed",
        (e: Error) => String((e.cause as Error | undefined)?.message ?? e.message),
      );
    await db.execute(sql`truncate consent_records`);
    await recordConsent(["+919876500400"], { marketing: true }, "centre");
    expect(await refused(sql`update consent_records set granted = false`)).toMatch(/append-only/);
    expect(await refused(sql`delete from consent_records`)).toMatch(/append-only/);
    expect(
      (await db.execute(sql`select count(*)::int as n from consent_records`))[0],
    ).toMatchObject({ n: 2 });
  });
});
