import { expect, test } from "@playwright/test";
import { asRole, desktopOnly } from "../admin/helpers";

test("a manager sends an offer campaign to opted-in customers", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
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
