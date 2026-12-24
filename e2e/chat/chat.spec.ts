import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../../src/messages/chat/en";
import gu from "../../src/messages/chat/gu";
import { asRole, desktopOnly } from "../admin/helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);
const WAIT = { timeout: 25_000 };
/** Spread runs across films and shows so repeated runs don't sell one show out. */
const pick = (n: number) => Math.floor(Math.random() * n);
const TIME = /^\d{1,2}:\d{2} [AP]M,/;
/** A fresh mobile per booking, so repeat runs stay under the bookings-per-mobile-per-hour limit. */
const mobile = () => `9${String(Date.now()).slice(-9)}`;
const guDigits = (s: string) => s.replace(/\d/g, (d) => "૦૧૨૩૪૫૬૭૮૯"[Number(d)]);

async function shot(page: Page, name: string) {
  if (process.env.SHOTS)
    await page.screenshot({ path: `.shots/e2e-${test.info().project.name}-${name}.png` });
}

async function openChat(page: Page, locale: "en" | "gu" = "en") {
  await page.addInitScript(() => {
    sessionStorage.setItem("interval:opened", "1");
    localStorage.setItem("ivl:chat:greeted", "1");
  });
  await page.goto(`/${locale}`);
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
  await expect(panel.locator("button[type=submit]")).toBeEnabled(WAIT);
  await box.press("Enter");
}

const tap = (panel: Locator, name: string | RegExp) =>
  panel
    .getByRole("button", { name, exact: typeof name === "string" })
    .last()
    .click(WAIT);

/** From the films card to a paid ticket. Labels are the widget's own copy. */
async function finishBooking(
  page: Page,
  panel: Locator,
  t: typeof en,
  category: RegExp,
  bookThese: string,
  phoneText: string,
  dayAfter: string,
) {
  const films = panel.getByRole("button", { name: t.book, exact: true });
  await expect(films.first()).toBeVisible(WAIT);
  await films.nth(pick(await films.count())).click();
  const later = panel.getByRole("button", { name: dayAfter, exact: true }).last();
  const book = panel.getByRole("button", { name: bookThese, exact: true }).last();
  const count = panel.getByRole("button", { name: /^2 / });
  const cat = panel.getByRole("button", { name: category }).last();
  const grid = panel
    .getByRole("grid")
    .or(panel.getByRole("button", { name: t.mx.seeMap }))
    .last();
  const chip = panel.getByRole("button", { name: TIME }).and(panel.locator(":enabled"));
  for (let i = 0; i < 5 && !(await book.isVisible()); i++) {
    await later.click(WAIT);
    const ready = await chip
      .first()
      .waitFor({ timeout: 10_000 })
      .then(
        () => true,
        () => false,
      );
    if (!ready)
      await panel.getByRole("list", { name: "Suggestions" }).getByRole("button").nth(1).click();
    await expect(chip.first()).toBeVisible(WAIT);
    await chip.nth(pick(await chip.count())).click();
    await expect(count.or(cat).or(grid).first()).toBeVisible(WAIT);
    if (await count.isVisible()) {
      await count.click();
      await expect(cat.or(grid).first()).toBeVisible(WAIT);
    }
    if (await cat.isVisible()) await cat.click();
    await expect(book.or(later).first()).toBeVisible(WAIT);
  }
  await shot(page, "seats");
  await tap(panel, bookThese);
  await say(panel, phoneText);
  const confirm = panel.getByRole("button", { name: t.confirmPay, exact: true }).last();
  const again = panel.getByRole("button", { name: bookThese, exact: true }).last();
  await expect(confirm.or(again).first()).toBeVisible(WAIT);
  if (!(await confirm.isVisible())) await again.click();
  await tap(panel, t.confirmPay);
  const pay = panel
    .getByRole("button", { name: new RegExp(t.payNow.replace("{amount}", "₹.+")) })
    .last();
  const otp = panel.getByText(/\b\d{6}\b/).last();
  await expect(pay.or(otp).first()).toBeVisible(WAIT);
  if (!(await pay.isVisible()))
    await say(panel, (await otp.textContent())!.match(/\d{6}(?!.*\d{6})/)![0]);
  await shot(page, "pay");
  await pay.click(WAIT);
  await tap(panel, t.testSucceed);
}

test("books a ticket in English with guided buttons", async ({ page }) => {
  const panel = await openChat(page);
  await say(panel, "Book tickets");
  await tap(panel, "Ahmedabad");
  await shot(page, "films");
  await finishBooking(
    page,
    panel,
    en,
    /^(Classic|Prime|Recliner) ·/,
    "Book these",
    mobile(),
    "Day after",
  );
  await expect(panel.getByText(/Lights up\. You're booked!/).first()).toBeVisible(WAIT);
  await expect(panel.getByText(/IV[A-Z0-9]{6}/).first()).toBeVisible();
  await shot(page, "ticket");
});

test("books a ticket typed in Gujarati script", async ({ page }) => {
  const panel = await openChat(page, "gu");
  await say(panel, "મારે કાલે અમદાવાદમાં 2 ટિકિટ જોઈએ છે");
  await expect(panel.getByText("કઈ ફિલ્મ જોવી છે?").first()).toBeVisible(WAIT);
  await finishBooking(
    page,
    panel,
    gu,
    /^(ક્લાસિક|પ્રાઇમ|રિક્લાઇનર) ·/,
    "આ જ બુક કરો",
    guDigits(mobile().replace(/^(\d{5})/, "$1 ")),
    "પરમ દિવસે",
  );
  await expect(panel.getByText(/તમારી બુકિંગ થઈ ગઈ/).first()).toBeVisible(WAIT);
});

test("books a ticket typed in Hinglish", async ({ page }) => {
  const panel = await openChat(page);
  await say(panel, "mujhe kal ke liye 2 tickets chahiye Ahmedabad mein");
  await expect(panel.getByText("Kaunsi film dekhni hai?").first()).toBeVisible(WAIT);
  await finishBooking(
    page,
    panel,
    en,
    /^(Classic|Prime|Recliner) ·/,
    "Yahi book karo",
    `mera number ${mobile()} hai`,
    "Parson",
  );
  await expect(panel.getByText(/Aapki booking ho gayi/).first()).toBeVisible(WAIT);
});

test("looks up a booking and cancels it", async ({ page }) => {
  const phone = mobile();
  const panel = await openChat(page);
  await say(panel, "Book tickets");
  await tap(panel, "Ahmedabad");
  await finishBooking(
    page,
    panel,
    en,
    /^(Classic|Prime|Recliner) ·/,
    "Book these",
    phone,
    "Day after",
  );
  const booked = panel.getByText(/Booking ID IV[A-Z0-9]{6}\./).last();
  await expect(booked).toBeVisible(WAIT);
  const code = (await booked.innerText()).match(/IV[A-Z0-9]{6}/)![0];

  await panel.getByRole("button", { name: en.mx.menu }).click();
  await panel.getByRole("button", { name: en.startOver }).click();
  await page.getByRole("button", { name: en.yes }).click();
  await say(panel, "Find my booking");
  await expect(panel.getByText("What's your booking ID? It starts with IV.").first()).toBeVisible(
    WAIT,
  );
  await say(panel, code);
  await say(panel, phone.replace(/^(\d{5})/, "$1 "));
  await expect(panel.getByText("Found it.").first()).toBeVisible(WAIT);
  await tap(panel, "Cancel my booking");
  await expect(panel.getByText(en.refundYouGet).first()).toBeVisible(WAIT);
  await shot(page, "refund");
  await panel.getByRole("button", { name: new RegExp(`^${en.confirmCancel} ·`) }).click();
  await expect(panel.getByText(new RegExp(`Booking ${code} is cancelled`)).first()).toBeVisible(
    WAIT,
  );
});

test("asks for a person", async ({ page }) => {
  const panel = await openChat(page);
  await say(panel, "hi");
  await expect(panel.getByRole("button", { name: "Find my booking" })).toBeVisible(WAIT);
  await panel.getByRole("banner").getByRole("button", { name: en.mx.agent }).click();
  await panel.getByRole("radio", { name: en.mx.handoffReasons[1] }).click();
  await panel.getByRole("button", { name: en.mx.handoffSend }).click();
  await expect(
    panel.getByText(new RegExp(`${en.handoffWaiting}|${en.callbackTitle}`)).first(),
  ).toBeVisible(WAIT);
  await shot(page, "handoff");
});

test("knows the page: offers seats for the show being viewed", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("interval:opened", "1");
    localStorage.setItem("ivl:chat:greeted", "1");
  });
  await page.goto("/en/movies");
  await page.locator('main a[href^="/en/movies/"]').first().click();
  const chip = page.locator('#showtimes a[href^="/en/book/"]').first();
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  await expect(page).toHaveURL(/\/en\/book\/[0-9a-f-]{36}$/);
  const panel = page.locator("[data-chat-panel]");
  await page.locator("[data-chat-launcher]").first().click();
  await expect(panel.getByText(en.quick.promptShow)).toBeVisible(WAIT);
  await tap(panel, en.quick.thisShow);
  await expect(panel.getByText("How many tickets?").last()).toBeVisible(WAIT);
  await expect(panel.getByText(en.quick.promptShow)).toBeHidden();
});

test("hand-off round trip: staff joins, replies live and hands back", async ({
  page,
  browser,
}, info) => {
  test.skip(desktopOnly(info), "staff sign-in runs once, on desktop");
  const panel = await openChat(page);
  await say(panel, "hi");
  await expect(panel.getByRole("button", { name: "Find my booking" })).toBeVisible(WAIT);
  await panel.getByRole("banner").getByRole("button", { name: en.mx.agent }).click();
  await panel.getByRole("radio", { name: en.mx.handoffReasons[1] }).click();
  await panel.getByRole("button", { name: en.mx.handoffSend }).click();
  await expect(
    panel.getByText(new RegExp(`${en.handoffWaiting}|${en.callbackTitle}`)).first(),
  ).toBeVisible(WAIT);
  test.skip(await panel.getByText(en.callbackTitle).isVisible(), "box office is closed");
  await expect(panel.getByRole("log").getByText(en.handoffWaiting)).toHaveCount(1);

  const log = panel.getByRole("log");
  const id = await page.evaluate(() => localStorage.getItem("ivl:chat:conversation"));
  const staff = await asRole(browser, "priya", info);
  const post = (data: object) =>
    staff.page.request.post(`/api/admin/inbox/${id}`, {
      data,
      headers: { origin: new URL(page.url()).origin },
    });
  expect((await post({ action: "accept" })).ok()).toBe(true);
  await expect(log.getByText(/Priya from Box Office joined/)).toHaveCount(1, WAIT);
  expect((await post({ action: "reply", text: "Priya here, how can I help?" })).ok()).toBe(true);
  await expect(log.getByText("Priya here, how can I help?")).toBeVisible(WAIT);

  await page.reload();
  await expect(log.getByText(/Priya from Box Office joined/)).toHaveCount(1, WAIT);
  await expect(log.getByText("Priya here, how can I help?")).toBeVisible();

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await page.route(/\/api\/chat\/[\w-]{36}\/live$/, async (route) => {
    await wait(4000);
    await route.continue().catch(() => {});
  });
  const history = () => page.waitForResponse(/\/api\/chat\/[\w-]{36}$/, WAIT);
  let loaded = history();
  await page.reload();
  await (await loaded).finished();
  expect((await post({ action: "reply", text: "Still with you." })).ok()).toBe(true);
  await expect(log.getByText("Still with you.")).toHaveCount(1, WAIT);

  expect((await post({ action: "return" })).ok()).toBe(true);
  await expect(log.getByText(/back with Maxi/)).toBeVisible(WAIT);

  await page.route(/\/api\/chat$/, async (route) => {
    await wait(7000);
    await route.continue().catch(() => {});
  });
  loaded = history();
  await page.reload();
  await (await loaded).finished();
  loaded = history();
  await say(panel, "any offers?");
  await (await loaded).finished();
  await expect(log.getByText("any offers?", { exact: true })).toHaveCount(1);
  await expect(log.getByText("Offers running now:")).toHaveCount(1, WAIT);
  await expect(log.getByText("any offers?", { exact: true })).toHaveCount(1);
  await staff.ctx.close();
});

test("the ticket prints as the guest decides, survives a reload and can be changed", async ({
  page,
}, info) => {
  const phone = info.project.name === "mobile";
  const panel = await openChat(page);
  const ticket = panel.getByRole("region", { name: en.mx.steps[5] });
  const part = (name: string) => ticket.getByRole("button", { name: new RegExp(`^${name}: `) });
  const unfold = async () => {
    if (phone) await ticket.getByRole("button", { expanded: false }).click();
  };
  await expect(panel.getByRole("button", { name: en.mx.actions.book })).toBeVisible();
  await expect(ticket).toHaveCount(0);

  await say(panel, "Two tickets in Surat tomorrow");
  await expect(ticket).toContainText("Surat", WAIT);
  await expect(ticket).toContainText("× 2");
  await expect(part(en.mx.steps[0])).toHaveCount(0);

  await page.reload();
  await expect(ticket).toContainText("Surat", WAIT);
  await unfold();
  await expect(part(en.mx.slip.place)).toBeEnabled(WAIT);
  await part(en.mx.slip.place).click();
  await expect(panel.getByRole("log").getByText("Change place")).toBeVisible();
  await expect(ticket).not.toContainText("Surat", WAIT);
  await expect(ticket).toContainText("× 2");
  await tap(panel, "Rajkot");
  await expect(ticket).toContainText("Rajkot", WAIT);
});
