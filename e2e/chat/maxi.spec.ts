import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../../src/messages/chat/en";
import gu from "../../src/messages/chat/gu";
import hi from "../../src/messages/chat/hi";
import { asRole, desktopOnly, sql } from "../admin/helpers";

test.setTimeout(90_000);
const WAIT = { timeout: 25_000 };

async function openChat(page: Page, path = "/en") {
  await page.addInitScript(() => {
    sessionStorage.setItem("interval:opened", "1");
    localStorage.setItem("ivl:chat:greeted", "1");
  });
  await page.goto(path);
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const panel = page.locator("[data-chat-panel]");
  await expect(async () => {
    await page.locator("[data-chat-launcher]").first().click();
    await expect(panel).toBeVisible({ timeout: 2000 });
  }).toPass(WAIT);
  return panel;
}

async function say(panel: Locator, text: string) {
  const box = panel.getByRole("textbox");
  await expect(box).toBeEnabled(WAIT);
  await box.fill(text);
  await box.press("Enter");
}

async function upcomingShows(n: number) {
  const db = sql();
  const rows = await db<{ id: string }[]>`
    select id from shows where starts_at > now() + interval '3 hours' and status = 'scheduled'
    order by random() limit ${n}`;
  await db.end();
  return rows.map((r) => r.id);
}

const origin = (page: Page) => ({ origin: new URL(page.url()).origin });

test("says it is an AI, explains its limits, switches language and text size", async ({ page }) => {
  const panel = await openChat(page);
  const head = panel.getByRole("banner");
  await head.getByRole("button", { name: en.mx.aiLabel }).click();
  await expect(panel.getByText(en.mx.aiTitle)).toBeVisible();
  await expect(panel.getByText(en.mx.aiLimits[2])).toBeVisible();
  await expect(head.getByRole("button", { name: en.mx.agent })).toBeVisible();

  const zoom = () => panel.evaluate((el) => getComputedStyle(el).getPropertyValue("--c-zoom"));
  const before = Number(await zoom());
  await panel.getByRole("button", { name: en.mx.textBigger }).click();
  expect(Number(await zoom())).toBeGreaterThan(before);

  await head.getByRole("combobox", { name: en.mx.language }).selectOption("gu");
  await expect(panel.getByRole("button", { name: gu.mx.actions.book })).toBeVisible(WAIT);
  await expect(panel).toHaveAttribute("lang", "gu");
});

test("reading modes stick across reloads", async ({ page }) => {
  const panel = await openChat(page);
  await panel.getByRole("button", { name: en.mx.menu }).click();
  await panel.getByRole("switch", { name: new RegExp(en.mx.senior) }).click();
  await panel.getByRole("switch", { name: new RegExp(en.mx.contrast) }).click();
  await expect(panel).toHaveAttribute("data-senior", "");
  await expect(panel).toHaveAttribute("data-contrast", "");
  await page.reload();
  await expect(async () => {
    if (!(await panel.isVisible()))
      await page.locator("[data-chat-launcher]").first().click({ timeout: 1000 });
    await expect(panel).toHaveAttribute("data-senior", "", { timeout: 1000 });
  }).toPass(WAIT);
});

test("FAQ button lists common questions", async ({ page }) => {
  const panel = await openChat(page);
  await panel.getByRole("button", { name: en.mx.actions.faq, exact: true }).click();
  const faq = panel
    .getByRole("group")
    .filter({ has: page.locator("summary") })
    .first();
  await expect(panel.getByText(en.mx.faqTitle).last()).toBeVisible(WAIT);
  await faq.locator("summary").click();
  await expect(faq).toHaveAttribute("open", "");
});

test("continue on WhatsApp opens a signed resume link only for this browser", async ({
  page,
  browser,
}) => {
  const panel = await openChat(page);
  await say(panel, "any offers?");
  await expect(panel.getByRole("button", { name: en.mx.menu })).toBeEnabled(WAIT);
  await expect(panel.getByRole("textbox")).toBeEnabled(WAIT);
  await panel.getByRole("button", { name: en.mx.menu }).click();
  const href = await panel.getByRole("link", { name: en.mx.continueWhatsApp }).getAttribute("href");
  const res = await page.request.get(href!, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toMatch(/^https:\/\/wa\.me\//);
  const stranger = await browser.newContext();
  expect(
    (await stranger.request.get(new URL(href!, page.url()).href, { maxRedirects: 0 })).status(),
  ).toBe(404);
  await stranger.close();
});

test("an unsure answer offers a person; an upset customer is offered one sooner", async ({
  page,
}) => {
  await page.route("**/api/chat", async (route) => {
    const body = route.request().postDataJSON() as { message?: string };
    const upset = /useless/i.test(body.message ?? "");
    const events = [
      { type: "meta", conversationId: crypto.randomUUID(), language: "en", status: "bot" },
      { type: "token", text: upset ? "I'm sorry about that." : "I'm not certain about parking." },
      {
        type: "done",
        messageId: crypto.randomUUID(),
        language: "en",
        unsure: !upset,
        mood: upset ? "upset" : undefined,
      },
    ];
    await route.fulfill({
      contentType: "application/x-ndjson",
      body: events.map((e) => JSON.stringify(e)).join("\n") + "\n",
    });
  });
  const panel = await openChat(page);
  await say(panel, "Is there valet parking?");
  await expect(panel.getByText(en.mx.unsure)).toBeVisible(WAIT);
  await expect(panel.getByRole("button", { name: en.mx.askPerson })).toBeVisible();
  await say(panel, "this is useless");
  await expect(panel.getByText(en.mx.upset)).toBeVisible(WAIT);
});

test("queues a message while offline and sends it when back", async ({ page, context }) => {
  const panel = await openChat(page);
  await context.setOffline(true);
  await say(panel, "hi");
  await expect(panel.getByText(en.mx.offline)).toBeVisible(WAIT);
  await expect(panel.getByText(en.mx.queued)).toBeVisible();
  await context.setOffline(false);
  await expect(panel.getByText(en.mx.queued)).toBeHidden(WAIT);
  await expect(panel.getByRole("button", { name: en.mx.helpful }).first()).toBeVisible(WAIT);
});

test("a reported answer reaches the staff list", async ({ page, browser }, info) => {
  test.skip(desktopOnly(info), "staff sign-in runs once, on desktop");
  const panel = await openChat(page);
  const note = `Wrong hours ${Date.now()}`;
  await say(panel, "hi");
  await panel.getByRole("button", { name: en.mx.notHelpful }).last().click(WAIT);
  await panel.getByRole("radio", { name: en.mx.reasons.wrong }).click();
  await panel.getByRole("textbox", { name: en.mx.reportNote }).fill(note);
  await panel.getByRole("button", { name: en.mx.reportSend }).click();
  await expect(panel.getByText(en.mx.reportThanks)).toBeVisible(WAIT);

  const staff = await asRole(browser, "priya", info);
  await staff.page.goto("/admin/reports");
  await expect(staff.page.getByText(note)).toBeVisible(WAIT);
  await staff.ctx.close();
});

test("watch-party poll: create, vote on the public page, book the winner", async ({
  page,
  browser,
}) => {
  await page.goto("/en");
  const ids = await upcomingShows(2);
  const res = await page.request.post("/api/chat/polls", {
    data: { showIds: ids },
    headers: origin(page),
  });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  const friend = await browser.newContext();
  const fp = await friend.newPage();
  await fp.goto(`/en/poll/${id}`);
  await expect(fp.getByRole("heading", { name: en.friends.pollTitle })).toBeVisible(WAIT);
  await fp.getByRole("button", { name: en.friends.vote }).first().click();
  await expect(fp.getByRole("button", { name: en.friends.voted })).toBeVisible(WAIT);
  await expect(fp.getByText(en.friends.leading)).toBeVisible();
  await expect(fp.getByRole("link", { name: en.friends.bookWinner })).toHaveAttribute(
    "href",
    /^\/en\/book\/[0-9a-f-]{36}$/,
  );
  await friend.close();
});

test("shared plan: held seats are visible and friends can join", async ({ page, browser }) => {
  await page.goto("/en");
  const [showId] = await upcomingShows(1);
  const map = (await (await page.request.get(`/api/shows/${showId}/seats`)).json()) as {
    seats: { id: string; state: string }[];
  };
  const free = map.seats.filter((s) => s.state === "available").slice(-2);
  const hold = await page.request.post("/api/holds", {
    data: { showId, seatIds: free.map((s) => s.id) },
    headers: origin(page),
  });
  expect(hold.ok()).toBe(true);
  const res = await page.request.post("/api/chat/plans", {
    data: { showId, host: "Aarav" },
    headers: origin(page),
  });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  const friend = await browser.newContext();
  const fp = await friend.newPage();
  await fp.goto(`/en/plan/${id}`);
  await expect(fp.getByRole("heading", { name: "Aarav is holding seats" })).toBeVisible(WAIT);
  await fp.getByRole("textbox", { name: en.friends.name }).fill("Meera");
  await fp.getByRole("button", { name: en.friends.imIn }).click();
  await expect(fp.getByText(en.friends.joined)).toBeVisible(WAIT);
  await expect(fp.getByText("Meera", { exact: true })).toBeVisible();
  await friend.close();
  await page.request.delete("/api/holds", { data: { showId }, headers: origin(page) });
});

test("one-line install: the embed can be framed and opens in the chosen language", async ({
  page,
}) => {
  const script = await page.request.get("/maxi.js");
  expect(script.ok()).toBe(true);
  expect(await script.text()).toContain("/embed/chat");
  const res = await page.goto("/embed/chat?lang=hi");
  expect(res?.headers()["x-frame-options"]).toBeUndefined();
  expect(res?.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  await page.locator("[data-chat-launcher]").first().click();
  await expect(
    page.locator("[data-chat-panel]").getByRole("button", { name: hi.mx.actions.book }),
  ).toBeVisible(WAIT);
});
