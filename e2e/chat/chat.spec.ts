import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../../src/messages/chat/en";
import gu from "../../src/messages/chat/gu";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);
const WAIT = { timeout: 25_000 };
const TIME = /^\d{1,2}:\d{2} [AP]M,/;

async function shot(page: Page, name: string) {
  if (process.env.SHOTS)
    await page.screenshot({ path: `.shots/e2e-${test.info().project.name}-${name}.png` });
}

async function openChat(page: Page, locale: "en" | "gu" = "en") {
  await page.addInitScript(() => {
    sessionStorage.setItem("interval:opened", "1");
    localStorage.setItem("ivl:chat:greeted", "1");
  });
  if (process.env.DEBUG_CHAT)
    page.on(
      "response",
      (r) =>
        r.url().includes("/api/chat") && console.log(r.status(), r.request().method(), r.url()),
    );
  await page.goto(`/${locale}`);
  await page.locator("[data-chat-launcher]").first().click();
  const panel = page.locator("[data-chat-panel]");
  await expect(panel).toBeVisible(WAIT);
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
) {
  await panel.getByRole("button", { name: t.book, exact: true }).first().click(WAIT);
  const chip = panel.getByRole("button", { name: TIME }).and(panel.locator(":enabled"));
  await expect(chip.first()).toBeVisible(WAIT);
  await chip.first().click();
  await shot(page, "showtime");
  const count = panel.getByRole("button", { name: /^2 / });
  const cat = panel.getByRole("button", { name: category }).last();
  const grid = panel.getByRole("grid").last();
  await expect(count.or(cat).or(grid).first()).toBeVisible(WAIT);
  if (await count.isVisible()) {
    await count.click();
    await expect(cat.or(grid).first()).toBeVisible(WAIT);
  }
  if (await cat.isVisible()) await cat.click();
  await expect(grid).toBeVisible(WAIT);
  await shot(page, "seats");
  await tap(panel, bookThese);
  await say(panel, phoneText);
  const confirm = panel.getByRole("button", { name: t.confirmPay, exact: true }).last();
  const again = panel.getByRole("button", { name: bookThese, exact: true }).last();
  await expect(confirm.or(again).first()).toBeVisible(WAIT);
  if (!(await confirm.isVisible())) await again.click();
  await tap(panel, t.confirmPay);
  await shot(page, "pay");
  await panel
    .getByRole("button", { name: new RegExp(t.payNow.replace("{amount}", ".+")) })
    .last()
    .click(WAIT);
  await tap(panel, t.testSucceed);
}

test("books a ticket in English with guided buttons", async ({ page }) => {
  const panel = await openChat(page);
  await say(panel, "Book tickets");
  await tap(panel, "Ahmedabad");
  await shot(page, "films");
  await finishBooking(page, panel, en, /^(Classic|Prime|Recliner) ·/, "Book these", "9876543210");
  await expect(panel.getByText(/Lights up\. You're booked!/).first()).toBeVisible(WAIT);
  await expect(panel.getByText(/IV[A-Z0-9]{6}/).first()).toBeVisible();
  await shot(page, "ticket");
});

test("books a ticket typed in Gujarati script", async ({ page }) => {
  const panel = await openChat(page, "gu");
  await say(panel, "મારે કાલે અમદાવાદમાં 2 ટિકિટ જોઈએ છે");
  await expect(panel.getByText("કઈ ફિલ્મ જોવી છે?").first()).toBeVisible(WAIT);
  await finishBooking(page, panel, gu, /^(ક્લાસિક|પ્રાઇમ|રિક્લાઇનર) ·/, "આ જ બુક કરો", "૯૮૭૬૫ ૪૩૨૧૦");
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
    "mera number 9876543210 hai",
  );
  await expect(panel.getByText(/Aapki booking ho gayi/).first()).toBeVisible(WAIT);
});

test("looks up a booking and cancels it", async ({ page }) => {
  const panel = await openChat(page);
  await say(panel, "Book tickets");
  await tap(panel, "Ahmedabad");
  await finishBooking(page, panel, en, /^(Classic|Prime|Recliner) ·/, "Book these", "9876543210");
  const booked = panel.getByText(/Booking ID IV[A-Z0-9]{6}\./).last();
  await expect(booked).toBeVisible(WAIT);
  const code = (await booked.innerText()).match(/IV[A-Z0-9]{6}/)![0];

  await page.getByRole("button", { name: en.startOver }).click();
  await page.getByRole("button", { name: en.yes }).click();
  await say(panel, "Find my booking");
  await expect(panel.getByText("What's your booking ID? It starts with IV.").first()).toBeVisible(
    WAIT,
  );
  await say(panel, code);
  await say(panel, "98765 43210");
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
  await panel.getByRole("banner").getByRole("button", { name: en.talkToHuman }).click();
  await expect(
    panel.getByText(new RegExp(`${en.handoffWaiting}|${en.callbackTitle}`)).first(),
  ).toBeVisible(WAIT);
  await shot(page, "handoff");
});
