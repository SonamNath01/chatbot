import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { resetFixtures } from "../helpers/fixtures";

const SID = "a".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": SID }),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

const { subscribeAlert } = await import("@/components/site/actions");
const form = (mobile: string) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    kind: "re_release",
    mobile,
    consent: "on",
    consentText: "Message me when a classic is back. Reply STOP to stop.",
    language: "en",
  }))
    fd.set(k, v);
  return fd;
};

describe("site alert sign-ups", () => {
  beforeEach(async () => {
    await resetFixtures();
    await db.execute(sql`truncate site_alerts, booking_otps`);
  });

  it("need the mobile verified in this browser before it is stored for sending", async () => {
    const r = await subscribeAlert({ status: "idle" }, form("9876500123"));
    expect(r).toMatchObject({ status: "invalid", fields: ["verify"] });
    expect(await db.select().from(schema.siteAlerts)).toHaveLength(0);

    await db.insert(schema.bookingOtps).values({
      phone: "+919876500123",
      sessionId: SID,
      codeHash: "x",
      expiresAt: new Date(Date.now() + 60_000),
      verifiedAt: new Date(),
    });
    expect(await subscribeAlert({ status: "idle" }, form("9876500123"))).toMatchObject({
      status: "done",
    });
    expect(await db.select().from(schema.siteAlerts)).toHaveLength(1);
  });
});
