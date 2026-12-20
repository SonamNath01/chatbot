import { expect, test } from "@playwright/test";

test("an alert sign-up confirms the mobile with a code first", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ivl:chat:greeted", "1"));
  await page.goto("/en/calendar");
  const form = page.locator("form").filter({ hasText: "classic or re-release" });
  await form.getByLabel("Mobile number").fill(`98${String(Date.now()).slice(-8)}`);
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Notify me" }).click();
  const hint = form.getByText(/Test code: \d{6}/);
  await expect(hint).toBeVisible();
  const code = (await hint.textContent())!.match(/\d{6}/)![0];
  await form.getByLabel(/Code sent on WhatsApp/).fill("000000");
  await form.getByRole("button", { name: "Notify me" }).click();
  await expect(form.getByText("That code doesn't match. Try again.")).toBeVisible();
  await form.getByLabel(/Code sent on WhatsApp/).fill(code);
  await form.getByRole("button", { name: "Notify me" }).click();
  await expect(form.getByText("Done. We'll message you when a classic is back.")).toBeVisible();
});
