import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { hasConsent } from "@/lib/care/consent";
import { openContact } from "@/lib/care/pii";
import { chat, setup } from "../bot/helpers";

beforeEach(async () => {
  await setup();
  await db.execute(sql`truncate consent_records, complaints cascade`);
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("care in the guided chat", () => {
  it("shows the complaint form card with the grievance officer on the web", async () => {
    const c = chat();
    await c.say("I want to complain about the staff");
    const card = c.card("complaint");
    expect(card.ref).toBeUndefined();
    expect(card.officer.name).toBeTruthy();
    expect(c.last.text).toMatch(/raise it with the team/);
  });

  it("moves on to privacy choices after a complaint card", async () => {
    const c = chat();
    await c.say("I want to raise a complaint");
    c.card("complaint");
    await c.say("Change my privacy settings");
    expect(c.card("consent").choices).toBeTruthy();
  });

  it("raises a complaint on WhatsApp from the sender's number, then tracks it", async () => {
    const c = chat({ channel: "whatsapp", waPhone: "919812345678" });
    await c.say("मुझे शिकायत करनी है");
    expect(c.last.text).toBeTruthy();
    await c.say("Popcorn was stale and cold, and the counter staff were rude");
    const [row] = await db.select().from(schema.complaints);
    expect(row).toMatchObject({ channel: "whatsapp", category: "food" });
    expect(openContact(row).phone).toBe("+919812345678");
    expect(c.last.text).toContain(row.ref);
    await c.say(`status of ${row.ref}`);
    expect(c.last.text).toContain(row.ref);
    expect(c.card("complaint").status).toBe("open");
  });

  it("will not show a complaint to a different number", async () => {
    const a = chat({ channel: "whatsapp", waPhone: "919812345678" });
    await a.say("I want to raise a complaint");
    await a.say("The seat recliner was broken in screen 2");
    const [row] = await db.select().from(schema.complaints);
    const b = chat({ channel: "whatsapp", waPhone: "919800000000" });
    await b.say(`status of ${row.ref}`);
    expect(b.last.cards.some((x) => x.kind === "complaint")).toBe(false);
  });

  it("opens privacy choices on the web and records a WhatsApp withdrawal", async () => {
    const web = chat();
    await web.say("I want to manage my consent");
    expect(web.card("consent").choices.marketing).toBeNull();
    const { privacyTool } = await import("@/lib/care/bot");
    const wa = chat({ channel: "whatsapp", waPhone: "919811112222" });
    await wa.say("hi");
    const { conv, ctx } = await wa.ctx();
    await privacyTool(
      { purpose: "marketing", allow: false },
      {
        conv,
        ctx,
        sessionId: "",
        channel: "whatsapp",
        language: "en",
        lang: "en",
        userText: "",
        baseUrl: "",
      },
    );
    expect(await hasConsent("+919811112222", "marketing")).toBe(false);
    const rows = await db.select().from(schema.consentRecords);
    expect(rows.find((r) => r.purpose === "marketing")).toMatchObject({
      granted: false,
      source: "whatsapp",
    });
  });
});
