import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";

vi.mock("@/lib/booking/otp", async (orig) => ({
  ...(await orig<typeof import("@/lib/booking/otp")>()),
  otpDeliverable: () => true,
}));

const { chat, pay, setup } = await import("./helpers");
type Fx = Awaited<ReturnType<typeof setup>>;

let fx: Fx;
beforeEach(async () => {
  fx = await setup();
});

async function toPayment(c: ReturnType<typeof chat>, phone = "98765 43210") {
  await c.say("Book tickets");
  await c.tap("/city ahmedabad");
  await c.act("select_film", { filmId: fx.film.id });
  await c.act("select_show", { showId: fx.show.id });
  await c.tap("/count 2");
  if (c.last.replies.some((r) => r.value.startsWith("/cat"))) await c.tap("/cat prime");
  await c.tap("/hold");
  if (!c.last.cards.some((x) => x.kind === "confirm")) await c.say(phone);
  return c.act("confirm_payment");
}

const bookings = (id: string) =>
  db.select().from(schema.bookings).where(eq(schema.bookings.conversationId, id));
const devCode = (text: string) => text.match(/(\d{6})/)?.[1] ?? "";

describe("chat booking needs a verified mobile", () => {
  it("sends a code, refuses a wrong one, books after the right one", async () => {
    const c = chat();
    const t = await toPayment(c);
    expect(t.text).toMatch(/6-digit code on WhatsApp to ••••••3210/);
    expect(t.cards.some((x) => x.kind === "payment")).toBe(false);
    expect(await bookings(c.id)).toHaveLength(0);
    const code = devCode(t.text.split("Test code")[1] ?? "");
    expect(code).toMatch(/^\d{6}$/);

    const wrong = await c.say(code === "000000" ? "111111" : "000000");
    expect(wrong.text).toMatch(/didn't match/);
    expect(await bookings(c.id)).toHaveLength(0);

    const ok = await c.say(code);
    expect(ok.text).toMatch(/Number verified/);
    expect(ok.cards.some((x) => x.kind === "payment")).toBe(true);
    expect(await bookings(c.id)).toHaveLength(1);

    const msgs = await db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, c.id));
    expect(msgs.some((m) => m.content.includes(code) && m.role === "user")).toBe(false);
    await pay(c);
    expect((await bookings(c.id))[0].status).toBe("paid");
  });

  it("doesn't ask again once the mobile is verified in this session", async () => {
    const c = chat();
    const t = await toPayment(c);
    await c.say(devCode(t.text.split("Test code")[1] ?? ""));
    const again = chat({ sessionId: c.sessionId });
    const t2 = await toPayment(again);
    expect(t2.text).not.toMatch(/6-digit code/);
    expect(t2.cards.some((x) => x.kind === "payment")).toBe(true);
  });

  it("lets the customer change the number", async () => {
    const c = chat();
    await toPayment(c);
    const t = await c.tap("/otp change");
    expect(t.text).toMatch(/number|email/i);
    const { ctx } = await c.ctx();
    expect(ctx.otpPhone).toBeUndefined();
    expect(ctx.flow).toBe("contact");
  });

  it("asks for a mobile when only an email was given", async () => {
    const c = chat();
    await toPayment(c, "me@example.com");
    expect(c.last.text).toMatch(/need your mobile number/);
    expect(await bookings(c.id)).toHaveLength(0);
  });

  it("trusts the WhatsApp sender's own number", async () => {
    const c = chat({ channel: "whatsapp", waPhone: "919876543210" });
    await c.say("Book tickets");
    await c.tap("/city ahmedabad");
    await c.act("select_film", { filmId: fx.film.id });
    await c.act("select_show", { showId: fx.show.id });
    await c.tap("/count 2");
    await c.tap("/cat prime");
    await c.tap("/hold");
    const t = await c.tap("/pay");
    expect(t.text).not.toMatch(/6-digit code/);
    expect(await bookings(c.id)).toHaveLength(1);
  });
});
