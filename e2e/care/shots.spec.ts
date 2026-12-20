import { expect, test } from "@playwright/test";
import { asRole, desktopOnly } from "../admin/helpers";

/** SHOTS=1 only: every care page at 375, 768 and 1440 into .shots/, failing on console errors. */
const WIDTHS = [375, 768, 1440];
const PUBLIC = [
  "/en/complaints",
  "/hi/safety",
  "/en/track?ref=MC-2612-P3XH8T",
  "/gu/ticket-check",
  "/en/privacy",
  "/hi/my-data",
];
const ADMIN = [
  "/admin/complaints?view=all&range=90",
  "/admin/complaints/report",
  "/admin/complaints/officer",
  "/admin/privacy",
];

test.skip(!process.env.SHOTS, "screenshots only");
test.setTimeout(240_000);

test("public care pages", async ({ page, baseURL }, info) => {
  test.skip(desktopOnly(info));
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()} ${m.text()}`));
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: w < 768 ? 812 : 1000 });
    for (const path of PUBLIC) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({
        path: `.shots/care-${path.replace(/\W+/g, "-").slice(1, 40)}-${w}.png`,
        fullPage: true,
      });
    }
  }
  await page.context().addCookies([{ name: "mc_consent_e2e", value: "1", url: baseURL! }]);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: w < 768 ? 812 : 1000 });
    await page.goto("/gu");
    await expect(page.getByTestId("consent-popup")).toBeVisible();
    await page.getByTestId("consent-popup").getByRole("button").first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `.shots/care-consent-popup-${w}.png` });
  }
  expect(errors).toEqual([]);
});

test("chat cards", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  for (const [w, text, name] of [
    [375, "I want to raise a complaint", "complaint"],
    [1440, "Change my privacy settings", "consent"],
  ] as const) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 812 : 1000 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      sessionStorage.setItem("interval:opened", "1");
      localStorage.setItem("ivl:chat:greeted", "1");
    });
    await page.goto("/en");
    const panel = page.locator("[data-chat-panel]");
    await expect(async () => {
      if (!(await panel.isVisible())) await page.locator("[data-chat-launcher]").first().click();
      await expect(panel).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 25_000 });
    const box = panel.getByRole("textbox");
    await expect(box).toBeEnabled({ timeout: 25_000 });
    await box.fill(text);
    await box.press("Enter");
    await expect(panel.getByTestId(`chat-${name}`).last()).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `.shots/care-chat-${name}-${w}.png` });
    await ctx.close();
  }
});

test("admin care pages", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const { page, ctx } = await asRole(browser, "admin", info);
  for (const w of [375, 1440]) {
    await page.setViewportSize({ width: w, height: 1000 });
    for (const path of ADMIN) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({
        path: `.shots/care-admin-${path.replace(/\W+/g, "-").slice(7, 40)}-${w}.png`,
        fullPage: true,
      });
    }
    await page.goto("/admin/complaints?view=all&range=90");
    await page.getByRole("link", { name: "MC-2612-T5MV6Z" }).click();
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `.shots/care-admin-detail-${w}.png`, fullPage: true });
  }
  await ctx.close();
});
