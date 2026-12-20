import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("interval:opened", "1"));
});

test("films: coming soon tab, day strip and people search", async ({ page }) => {
  await page.goto("/en/movies?q=directed%20by%20nitesh%20tiwari");
  await expect(page.getByRole("link", { name: /Ramayana/ }).first()).toBeVisible();
  await page.goto("/en/movies");
  await page.getByRole("tab", { name: "Coming soon" }).click();
  await expect(page.getByRole("button", { name: /notify me|remind/i }).first()).toBeVisible();
});

test("calendar lists upcoming months and takes a consented alert", async ({ page }) => {
  await page.goto("/en/calendar");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const form = page
    .locator("form")
    .filter({ has: page.locator('input[name="mobile"]') })
    .last();
  await form.locator('input[name="mobile"]').fill("98250 12345");
  await form.getByRole("button", { name: "Notify me" }).click();
  await expect(form.getByText(/tick the box/i)).toBeVisible();
  await form.locator('input[name="consent"]').check();
  await form.getByRole("button", { name: "Notify me" }).click();
  await expect(page.getByText(/we'll message you/i).first()).toBeVisible();
});

test("lost and found: report then track by reference", async ({ page }) => {
  await page.goto("/en/lost-found");
  await page.getByLabel("What did you lose?").fill("Blue water bottle");
  await page.getByLabel("Your name").fill("Asha Patel");
  const report = page.locator("form").first();
  await report.locator('input[name="mobile"]').fill("9825012345");
  await report.locator('input[name="consent"]').check();
  await report.getByRole("button", { name: "Report it" }).click();
  const done = page.getByText(/your reference is/i);
  await expect(done).toBeVisible();
  const ref = (await done.textContent())!.match(/LF-[A-Z0-9]+/)![0];
  const track = page.locator('form:has(input[name="ref"])');
  await track.locator('input[name="ref"]').fill(ref);
  await track.locator('input[name="mobile"]').fill("9825012345");
  await track.getByRole("button", { name: "Check status" }).click();
  await expect(page.getByText("Reported").first()).toBeVisible();
});

test("trust pages: how Maxi works, status and pending badges", async ({ page }) => {
  await page.goto("/en/how-maxi-works");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/grievance officer/i).first()).toBeVisible();
  await page.goto("/en/status");
  await expect(page.getByText("Booking", { exact: true })).toBeVisible();
  await page.goto("/en/trust");
  await expect(page.getByText("Pending", { exact: true }).first()).toBeVisible();
  await expect(page.locator("footer").getByText(/official links only/i)).toBeVisible();
});

test("display modes persist and shortcuts sheet opens with ?", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcuts are a desktop feature");
  await page.goto("/en/help");
  await page.locator("footer").getByRole("switch", { name: "High contrast" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await page.locator("body").press("?");
  const keys = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(keys).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(keys).toBeHidden();
  await page.locator("body").press("f");
  await expect(page).toHaveURL(/\/en\/movies$/);
});

test("events, private screenings, festivals and family render", async ({ page }) => {
  for (const path of ["/en/events", "/en/private-screenings", "/en/festivals", "/en/family"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("kiosk hides site chrome and opens the chat", async ({ page }) => {
  await page.goto("/en/kiosk");
  await expect(page.locator("html")).toHaveAttribute("data-kiosk", "1");
  await expect(page.locator("[data-site-header]")).toBeHidden();
  await page.getByRole("button", { name: "Tap to start" }).click();
  await expect(page.locator("[data-chat-panel]")).toBeVisible({ timeout: 20_000 });
});

test("visit page without a token shows the no-access state", async ({ page }) => {
  await page.goto("/en/help/visit/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText(/open this page from your ticket link/i)).toBeVisible();
});
