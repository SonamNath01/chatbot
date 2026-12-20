import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { hasConsent, recordConsent } from "@/lib/care/consent";
import { accountReply } from "@/lib/whatsapp/account";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const PHONE = "+919800000077";

describe("WhatsApp STOP", () => {
  beforeEach(async () => {
    await resetFixtures();
    await db.execute(sql`truncate consent_records, site_alerts`);
  });

  it("withdraws offers and alert sign-ups for the sender, as the consent wording promises", async () => {
    await recordConsent([PHONE], { marketing: true }, "centre");
    await db.insert(schema.siteAlerts).values({
      kind: "re_release",
      mobile: PHONE,
      consent: true,
      consentText: "Reply STOP to stop.",
    });
    const [conv] = await db
      .insert(schema.conversations)
      .values({
        channel: "whatsapp",
        externalId: "919800000077",
        sessionId: "wa:stop",
        context: {},
      })
      .returning();
    const reply = await accountReply(
      { id: "m1", from: "919800000077", at: new Date(), kind: "text", text: "STOP" },
      conv,
    );
    expect(reply).not.toBeNull();
    expect(await hasConsent(PHONE, "marketing")).toBe(false);
    const [a] = await db.select().from(schema.siteAlerts);
    expect(a.consent).toBe(false);
  });
});
