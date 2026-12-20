import { expect, test, type Browser } from "@playwright/test";
import { asRole, desktopOnly } from "../admin/helpers";

/** A fresh customer who turns on offers in My Max, so the campaign has someone to reach. */
async function optInCustomer(browser: Browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("ivl:chat:greeted", "1"));
  await page.goto("/en/me");
  await page.getByLabel("Mobile number").fill(`96${String(Date.now()).slice(-8)}`);
  await page.getByRole("button", { name: "Send code" }).click();
  const hint = page.getByText(/Test code: \d{6}/);
  await expect(hint).toBeVisible();
  await page.getByLabel(/Code sent to/).fill((await hint.textContent())!.match(/\d{6}/)![0]);
  await page.getByRole("button", { name: "Verify and continue" }).click();
  const offers = page.getByRole("switch", { name: "Offers and new releases" });
  await offers.click();
  await expect(offers).toHaveAttribute("aria-checked", "true");
  await ctx.close();
}

test("a manager sends an offer campaign to opted-in customers", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  await optInCustomer(browser);
  const { ctx, page } = await asRole(browser, "admin", info);
  await page.goto("/admin/campaigns");
  const title = `Weekend recliners ${Date.now()}`;
  const fields = [
    ["English", title, "Recliners at ₹299 this weekend."],
    ["हिन्दी", "वीकेंड रिक्लाइनर", "इस वीकेंड रिक्लाइनर ₹299 में।"],
    ["ગુજરાતી", "વીકએન્ડ રિક્લાઇનર", "આ વીકએન્ડ રિક્લાઇનર ₹299 માં."],
  ];
  for (const [lang, t, body] of fields) {
    const group = page.getByRole("group", { name: lang });
    await group.getByLabel("Title").fill(t);
    await group.getByLabel("Message").fill(body);
  }
  await page.getByRole("button", { name: "Send campaign" }).click();
  await page.getByRole("button", { name: /^Confirm: send to \d+/ }).click();
  await expect(page.getByText(/^Sending to \d+ opted-in customers/)).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
  await ctx.close();
});
