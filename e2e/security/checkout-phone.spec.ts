import "dotenv/config";
import { expect, test } from "@playwright/test";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
test.afterAll(() => sql.end());

test("pay at the counter with only an email asks for a mobile", async ({ page }) => {
  const rows = await sql<{ id: string }[]>`
    select s.id from shows s
    where s.status = 'scheduled' and s.starts_at > now() + interval '8 hours' and s.starts_at < now() + interval '5 days'
      and (select count(*) from seats where screen_id = s.screen_id) >= 200
    order by random() limit 1`;
  await page.addInitScript(() => localStorage.setItem("ivl:chat:greeted", "1"));
  await page.goto(`/en/book/${rows[0].id}`);
  await page.locator('[data-seat-id][aria-label$="available"]').first().waitFor();
  await page.getByRole("button", { name: "Best available", exact: true }).last().click();
  await page
    .getByRole("button", { name: /Continue/ })
    .filter({ visible: true })
    .first()
    .click();
  const warn = page.getByRole("dialog");
  if (await warn.isVisible().catch(() => false))
    await warn.getByRole("button", { name: "Continue anyway" }).click();
  await page.waitForURL(/\/checkout$/);
  await page.getByLabel("Email").fill("guest@example.com");
  await page.getByLabel(/I agree to the booking terms/).check();
  await page
    .getByRole("button", { name: /^Pay ₹/ })
    .filter({ visible: true })
    .first()
    .click();
  const review = page.getByRole("dialog", { name: "Check before you pay" });
  await review.getByText("Reserve now, pay at the counter").click();
  await review.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(
    page.getByText("Add your mobile number for this. We'll send a code to confirm it."),
  ).toBeVisible();
  await expect(page.getByLabel("Mobile number")).toBeFocused();
});
