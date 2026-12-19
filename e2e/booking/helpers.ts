import { expect, type Page } from "@playwright/test";

/** Verifies the checkout mobile number with the code shown in test mode. */
export async function verifyPhone(page: Page) {
  await page.getByRole("button", { name: "Verify", exact: true }).first().click();
  const hint = page.getByText(/Test mode: your code is \d{6}/);
  await expect(hint).toBeVisible();
  const code = (await hint.textContent())!.match(/\d{6}/)![0];
  await page.getByLabel("6-digit code").fill(code);
  await page.locator(".bk-otp").getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("Verified", { exact: true })).toBeVisible();
}
