import { expect, test } from "@playwright/test";
import { stepAt, totp } from "../../src/lib/admin/totp";
import { asRole, desktopOnly, signInViaForm, sql } from "./helpers";

test.beforeEach(({}, info) => test.skip(desktopOnly(info), "admin specs run on desktop"));

test("staff turn on two-step sign-in with an authenticator code", async ({ page }) => {
  const db = sql();
  try {
    await db`delete from staff_two_step where user_id = (select id from "user" where email = 'analyst@interval.test')`;
    await signInViaForm(page, "analyst");
    await page.goto("/admin/two-step");
    await page.getByRole("button", { name: "Set up with an app" }).click();
    const secret = (await page.getByTestId("totp-secret").innerText()).replace(/\s/g, "");
    await page.getByLabel("6-digit code").fill("000000");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(
      page
        .getByRole("alert")
        .or(page.getByText(/doesn't match|wrong|try again/i))
        .first(),
    ).toBeVisible();
    await page.getByLabel("6-digit code").fill(totp(secret, stepAt()));
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    const [row] =
      await db`select enabled_at from staff_two_step where user_id = (select id from "user" where email = 'analyst@interval.test')`;
    expect(row?.enabled_at).toBeTruthy();
  } finally {
    await db`delete from staff_two_step where user_id = (select id from "user" where email = 'analyst@interval.test')`;
    await db.end();
  }
});

test("the AI kill switch leaves quick-help on and can be turned back", async ({
  browser,
}, info) => {
  const { ctx, page } = await asRole(browser, "admin", info);
  await page.goto("/admin/bot");
  await expect(page.getByText("AI answers are on")).toBeVisible();
  await page.getByRole("button", { name: "Turn AI off" }).click();
  await expect(page.getByText("AI answers are off")).toBeVisible();
  await expect(page.getByText(/quick-help mode/i).first()).toBeVisible();
  await page.getByRole("button", { name: "Turn AI back on" }).click();
  await expect(page.getByText("AI answers are on")).toBeVisible();
  await ctx.close();
});

test("conversation search masks personal details", async ({ browser }, info) => {
  const { ctx, page } = await asRole(browser, "admin", info);
  await page.goto("/admin/conversations?q=cancel");
  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByRole("link").first()).toBeVisible();
  expect(await results.innerText()).not.toMatch(/\b[6-9]\d{9}\b|@[a-z0-9-]+\.[a-z]{2,}/i);
  await results.getByRole("link").first().click();
  await expect(page.getByRole("button", { name: /play/i })).toBeVisible();
  expect(await page.locator("main").innerText()).not.toMatch(/\b[6-9]\d{9}\b/);
  await ctx.close();
});

test("bookings export as a real Excel file", async ({ browser }, info) => {
  const { ctx, page } = await asRole(browser, "admin", info);
  await page.goto("/admin/bookings");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Excel" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  const file = await download.createReadStream();
  const head: Buffer = await new Promise((r) => file.once("data", (c) => r(c as Buffer)));
  expect(head.subarray(0, 2).toString()).toBe("PK");
  await ctx.close();
});

test("the camera is open to the ticket scanner and closed to the public site", async ({
  request,
}) => {
  const policy = async (path: string) =>
    (await request.get(path)).headers()["permissions-policy"] ?? "";
  expect(await policy("/admin/sign-in")).toContain("camera=(self)");
  expect(await policy("/en")).toContain("camera=()");
});
