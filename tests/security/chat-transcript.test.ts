import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { resetFixtures } from "../helpers/fixtures";

let sid = "a".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const { POST } = await import("@/app/api/chat/[conversationId]/transcript/route");
const VICTIM = "9876500042";

async function webChat(session: string, text: string) {
  const [c] = await db
    .insert(schema.conversations)
    .values({ channel: "web", sessionId: session })
    .returning();
  await db.insert(schema.messages).values({ conversationId: c.id, role: "user", content: text });
  return c.id;
}

const send = (conversationId: string, body: object) =>
  POST(new Request("http://localhost/x", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ conversationId }),
  } as never);

const outbox = () =>
  db
    .select()
    .from(schema.webhookEvents)
    .where(
      and(
        eq(schema.webhookEvents.source, "wa-sim"),
        eq(schema.webhookEvents.type, `out:91${VICTIM}`),
      ),
    );

describe("chat transcript", () => {
  beforeEach(async () => {
    await resetFixtures();
    await db.delete(schema.bookingOtps);
    await db.insert(schema.conversations).values({
      channel: "whatsapp",
      externalId: `91${VICTIM}`,
      lastUserMessageAt: new Date(),
      context: { simulated: true },
    });
  });

  it("won't WhatsApp a stranger's chat to a number this browser hasn't verified", async () => {
    sid = "e".repeat(32);
    const id = await webChat(sid, "URGENT: your booking failed, pay again at evil.example");
    const res = await send(id, { via: "whatsapp", to: VICTIM });
    expect(await res.json()).toEqual({ sent: false });
    expect(await outbox()).toHaveLength(0);
  });

  it("still sends to a number verified in this browser", async () => {
    sid = "f".repeat(32);
    await db.insert(schema.bookingOtps).values({
      phone: `+91${VICTIM}`,
      sessionId: sid,
      codeHash: "x",
      expiresAt: new Date(),
      verifiedAt: new Date(),
    });
    const id = await webChat(sid, "what time is the show?");
    expect(await (await send(id, { via: "whatsapp", to: VICTIM })).json()).toEqual({ sent: true });
  });

  it("limits emailed transcripts per recipient across sessions", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      sid = String(i).repeat(32);
      const id = await webChat(sid, "spam spam");
      statuses.push((await send(id, { via: "email", to: "target@example.com" })).status);
    }
    expect(statuses).toContain(429);
  });
});
