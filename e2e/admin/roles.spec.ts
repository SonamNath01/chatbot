import { expect, test } from "@playwright/test";
import { asRole, desktopOnly, expectDenied, signInViaForm } from "./helpers";

test.beforeEach(({}, info) => test.skip(desktopOnly(info), "admin specs run on desktop"));

test("signed-out staff are sent to sign in, and bad passwords are refused", async ({ page }) => {
  await page.goto("/admin/shows");
  await expect(page).toHaveURL(/\/admin\/sign-in/);
  await page.getByLabel("Email").fill("admin@interval.test");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByText(/don't match|too many attempts/i)).toBeVisible();
});

test("super admin signs in through the form and sees every screen", async ({ page }) => {
  await signInViaForm(page, "admin");
  await expect(page.getByRole("heading", { name: /house report/i })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  for (const label of [
    "Dashboard",
    "Inbox",
    "Bookings",
    "Check-in",
    "Shows",
    "Films",
    "Cinemas & screens",
    "Pricing",
    "Offers & coupons",
    "Cancellation policy",
    "Bot settings & FAQ",
    "Staff",
    "Audit log",
  ])
    await expect(
      nav.getByRole("link", {
        name: new RegExp(`^${label.replace(/[&]/g, "\\$&")}(?!\\s+[a-z])`),
      }),
    ).toBeVisible();
  await page.goto("/admin/staff");
  await expect(page.getByRole("heading", { name: "Staff" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add staff member" })).toBeVisible();
});

test("cinema manager is scoped to their cinema and kept out of team screens", async ({
  browser,
}, info) => {
  const { page, ctx } = await asRole(browser, "manager", info);
  await page.goto("/admin");
  await expect(page.getByText(/Scoped to/)).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  await expect(nav.getByRole("link", { name: "Shows" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Staff", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Audit log" })).toHaveCount(0);
  await page.goto("/admin/staff");
  await expectDenied(page);
  await page.goto("/admin/shows");
  await expect(page.getByRole("button", { name: "New show" })).toBeVisible();
  await expect(page.getByLabel("Cinema", { exact: true })).toHaveCount(0);
  await ctx.close();
});

test("box office lands in the inbox and can't see analytics or pricing", async ({
  browser,
}, info) => {
  const { page, ctx } = await asRole(browser, "priya", info);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/inbox/);
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  await expect(nav.getByRole("link", { name: "Check-in" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Pricing" })).toHaveCount(0);
  const csv = await page.request.get("/api/admin/analytics/export?section=daily");
  expect(csv.status()).toBe(403);
  await ctx.close();
});

test("analyst reads everything but every mutation is blocked", async ({ browser }, info) => {
  const { page, ctx } = await asRole(browser, "analyst", info);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /house report/i })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  await expect(nav.getByRole("link", { name: "Inbox" })).toHaveCount(0);

  const csv = await page.request.get("/api/admin/analytics/export?section=films");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");

  await page.goto("/admin/shows");
  await expect(page.getByText("Read only")).toBeVisible();
  await expect(page.getByRole("button", { name: "New show" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bulk schedule" })).toHaveCount(0);

  await page.goto("/admin/staff");
  await expectDenied(page);

  const origin = new URL(page.url()).origin;
  const headers = { origin, "content-type": "application/json" };
  const reply = await page.request.post("/api/admin/inbox/00000000-0000-4000-8000-000000000000", {
    headers,
    data: { action: "accept" },
  });
  expect(reply.status()).toBe(403);
  const checkin = await page.request.post("/api/admin/check-in", {
    headers,
    data: { code: "IVAAAAAA" },
  });
  expect(checkin.status()).toBe(403);
  await ctx.close();
});
