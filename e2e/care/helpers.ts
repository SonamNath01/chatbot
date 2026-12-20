import "dotenv/config";
import { expect, type Page } from "@playwright/test";
import { sql } from "../admin/helpers";

/** A fresh 10-digit mobile per run, so specs never share a customer. */
export const freshMobile = () => `9${String(Date.now()).slice(-9)}`;

/** Customer OTP sign-in on the privacy pages; the code is read from Better Auth's table. */
export async function signInWithMobile(page: Page, mobile: string) {
  await page.getByLabel("Mobile number").fill(mobile);
  await page.getByRole("button", { name: "Send code" }).click();
  const box = page.getByLabel(/Code sent to/);
  await expect(box).toBeVisible();
  const db = sql();
  const [v] = await db<{ value: string }[]>`
    select value from verification where identifier = ${`phone-number-otp-+91${mobile}`}
    order by created_at desc limit 1`;
  await db.end();
  await box.fill(v.value.split(":")[0]);
  await page.getByRole("button", { name: "Verify" }).click();
}
