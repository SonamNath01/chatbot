import { expect, test } from "@playwright/test";
import { freshMobile, signInWithMobile } from "./helpers";

test.beforeEach(async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "mc_consent_e2e", value: "1", url: baseURL! }]);
});

test("consent pop-up: age first, nothing optional pre-ticked, remembered after saving", async ({
  page,
}) => {
  await page.goto("/en");
  const pop = page.getByTestId("consent-popup");
  await expect(pop).toBeVisible();
  await pop.getByRole("button", { name: "Yes, 18 or older" }).click();
  const switches = pop.getByRole("switch");
  await expect(switches).toHaveCount(5);
  for (const s of await switches.all()) await expect(s).not.toBeChecked();
  await pop.getByRole("switch", { name: "WhatsApp updates" }).check();
  await pop.getByRole("button", { name: "Save my choices" }).click();
  await expect(pop).toBeHidden();
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(pop).toBeHidden();

  await page.goto("/en/privacy");
  await expect(page.getByRole("switch", { name: "WhatsApp updates" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Offers" })).not.toBeChecked();
});

test("under-18s need a parent's code first", async ({ page }) => {
  await page.goto("/en");
  const pop = page.getByTestId("consent-popup");
  await pop.getByRole("button", { name: "No, under 18" }).click();
  await pop.getByLabel("Parent or guardian's mobile").fill(freshMobile());
  await pop.getByRole("button", { name: "Send code" }).click();
  const hint = pop.getByText(/Development code: \d{6}/);
  await expect(hint).toBeVisible();
  const code = (await hint.textContent())!.match(/\d{6}/)![0];
  await pop.getByLabel(/Code sent to/).fill(code);
  await pop.getByRole("button", { name: "Verify" }).click();
  await expect(pop.getByText("your parent or guardian has agreed")).toBeVisible();
  await pop.getByRole("button", { name: "Allow all" }).click();
  await expect(pop).toBeHidden();
});

test("privacy centre: sign in, make a request, see my data", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mc:consent:v1", "seen"));
  const mobile = freshMobile();
  await page.goto("/en/privacy");
  await expect(page.getByRole("heading", { name: "Privacy and consent" })).toBeVisible();
  await expect(page.locator("main").getByText("Data Protection Board")).toBeVisible();
  await signInWithMobile(page, mobile);
  await expect(page.getByText(/Signed in as/)).toBeVisible();

  await page.getByRole("switch", { name: "Offers" }).check();
  await page.getByRole("button", { name: "Save choices" }).click();
  await expect(page.getByText("Saved. Changes apply straight away.")).toBeVisible();
  await expect(page.getByText("Your consent history").locator("..")).toContainText("Offers");

  await page.getByText("Nominate someone").click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Nominee's name and mobile").first()).toBeVisible();
  await page.getByText("See my data", { exact: true }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText(/Request PR-\d{4}-[A-Z0-9]{6} sent/)).toBeVisible();
  await expect(page.getByText(/We'll respond by/)).toBeVisible();

  await page.getByRole("link", { name: "See everything we hold about you" }).click();
  await expect(page.getByRole("heading", { name: "My data at a glance" })).toBeVisible();
  for (const h of [
    "Account",
    "Bookings",
    "Chats with Maxi",
    "Complaints",
    "Consent choices",
    "Privacy requests",
  ])
    await expect(page.getByRole("heading", { name: new RegExp(`^${h}`) })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download a copy" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
});
