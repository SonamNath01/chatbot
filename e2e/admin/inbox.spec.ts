import { expect, test } from "@playwright/test";
import { asRole, desktopOnly, sql } from "./helpers";

test.beforeEach(({}, info) => test.skip(desktopOnly(info), "admin specs run on desktop"));

test("box office accepts a hand-off, replies live and hands it back to the bot", async ({
  browser,
}, info) => {
  test.setTimeout(90_000);
  const db = sql();
  const name = `E2E Guest ${Date.now().toString(36)}`;
  const notify = (channel: string, event: unknown) =>
    db`select pg_notify('interval_rt', ${JSON.stringify({ channel, event })})`;

  const { page, ctx } = await asRole(browser, "priya", info);
  await page.route(/\/api\/admin\/inbox\/[\w-]{36}\/stream/, async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue().catch(() => {});
  });
  await page.goto("/admin/inbox");
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  await page.waitForTimeout(800);

  const [conv] = await db`
    insert into conversations (channel, session_id, language, status, context, last_user_message_at)
    values ('web', ${`e2e-${Date.now()}`}, 'en', 'waiting_human', ${db.json({ contact: { name } })}, now()) returning id`;
  await db`insert into messages (conversation_id, role, content) values (${conv.id}, 'user', 'My payment failed twice, can a person help?')`;
  await db`insert into handoffs (conversation_id, reason, trigger, status) values (${conv.id}, 'Payment failed twice', 'payment_failed', 'waiting')`;
  await notify("inbox", { type: "inbox", conversationId: conv.id, action: "new" });

  try {
    const item = page.getByRole("button", { name: new RegExp(name) });
    await expect(item).toBeVisible({ timeout: 15_000 });
    await item.click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    const log = page.getByRole("log", { name: "Transcript" });
    await expect(log.getByText("My payment failed twice")).toBeVisible();

    await page.getByRole("button", { name: "Accept" }).click();
    await expect(log.getByText(/Priya from Box Office joined/i)).toBeVisible();
    const [joined] =
      await db`select status, assigned_staff_id from conversations where id = ${conv.id}`;
    expect(joined.status).toBe("human");
    expect(joined.assigned_staff_id).toBeTruthy();

    await page.getByRole("button", { name: "One moment" }).click();
    await page.getByLabel(/Reply as Priya/).press("Enter");
    await expect(log.getByText("Give me one minute while I check that for you.")).toBeVisible();
    const staffMsgs =
      await db`select content from messages where conversation_id = ${conv.id} and role = 'staff'`;
    expect(staffMsgs.map((m) => m.content)).toContain(
      "Give me one minute while I check that for you.",
    );

    const [m] =
      await db`insert into messages (conversation_id, role, content) values (${conv.id}, 'user', 'Thank you, the seats are R4 and R5') returning id, created_at`;
    await notify(`conv:${conv.id}`, {
      type: "message",
      conversationId: conv.id,
      message: {
        id: m.id,
        role: "user",
        content: "Thank you, the seats are R4 and R5",
        createdAt: new Date(m.created_at).toISOString(),
      },
    });
    await expect(log.getByText("Thank you, the seats are R4 and R5")).toBeVisible();

    await page.getByRole("button", { name: /Hand back to bot|To bot/ }).click();
    await expect(page.getByText("Handed back to the assistant.")).toBeVisible();
    const [back] =
      await db`select status, assigned_staff_id from conversations where id = ${conv.id}`;
    expect(back.status).toBe("bot");
    expect(back.assigned_staff_id).toBeNull();
    const [h] =
      await db`select status, accepted_at from handoffs where conversation_id = ${conv.id}`;
    expect(h.status).toBe("returned");
    expect(h.accepted_at).toBeTruthy();
    const audits =
      await db`select action from audit_log where entity = 'conversation' and entity_id = ${conv.id} order by created_at`;
    expect(audits.map((a) => a.action)).toEqual([
      "handoff.accept",
      "handoff.reply",
      "handoff.return",
    ]);
  } finally {
    await db`delete from conversations where id = ${conv.id}`;
    await ctx.close();
    await db.end();
  }
});
