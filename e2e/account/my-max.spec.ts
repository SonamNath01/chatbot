import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
test.afterAll(() => sql.end());

const phone = () => `97${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

async function signIn(page: Page, path = "/en/me", number = phone()) {
  await page.addInitScript(() => localStorage.setItem("ivl:chat:greeted", "1"));
  await page.goto(path);
  await page.getByLabel("Mobile number").fill(number);
  await page.getByRole("button", { name: "Send code" }).click();
  const hint = page.getByText(/Test code: \d{6}/);
  await expect(hint).toBeVisible();
  const code = (await hint.textContent())!.match(/\d{6}/)![0];
  await page.getByLabel(/Code sent to/).fill(code);
  await page.getByRole("button", { name: "Verify and continue" }).click();
  return number;
}

async function payInSheet(page: Page) {
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Test payment").first()).toBeVisible();
  await sheet.getByRole("button", { name: /^Pay ₹/ }).click();
}

test.describe("My Max", () => {
  test("sign in, save preferences, consent and stars", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("heading", { name: "Hello", exact: true })).toBeVisible();
    await expect(page.getByText("Max Club points")).toBeVisible();

    await page.getByLabel("Your name").fill("Riya");
    await page.getByRole("button", { name: "On the aisle" }).click();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page.getByText("Preferences saved")).toBeVisible();

    const offers = page.getByRole("switch", { name: "Offers and new releases" });
    await expect(offers).toHaveAttribute("aria-checked", "false");
    await offers.click();
    await expect(offers).toHaveAttribute("aria-checked", "true");

    await page.reload();
    await expect(page.getByRole("heading", { name: "Hello, Riya" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Offers and new releases" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.getByRole("button", { name: "On the aisle" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("link", { name: "How we use your data" })).toHaveAttribute(
      "href",
      "/en/privacy",
    );

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("button", { name: "Send code" })).toBeVisible();
  });

  test("buy a gift card, check its balance and redeem it at checkout", async ({ page }) => {
    await signIn(page, "/en/gift-cards");
    await page.getByRole("button", { name: "₹500" }).click();
    await page.getByLabel("Their mobile number").fill(phone());
    await page.getByLabel("Their name").fill("Asha");
    await page.getByRole("button", { name: "Pay ₹500" }).click();
    await payInSheet(page);
    await expect(page.getByText("Gift card on its way")).toBeVisible();

    const [card] = await sql<{ code: string }[]>`
      select code from gift_cards order by created_at desc limit 1`;
    await page.getByLabel("Gift card code").fill(card.code);
    await page.getByRole("button", { name: "Check balance" }).click();
    await expect(page.getByText(`₹500 left on ${card.code}`)).toBeVisible();

    const [show] = await sql<{ id: string }[]>`
      select s.id from shows s
      where s.starts_at > now() + interval '6 hours' and s.starts_at < now() + interval '4 days'
        and s.status = 'scheduled'
      order by random() limit 1`;
    await page.goto(`/en/book/${show.id}`);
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
    await page.getByText("Gift card, points or wallet").click();
    await page.getByLabel("Gift card code").fill(card.code);
    await page.getByRole("button", { name: "Apply", exact: true }).last().click();
    await expect(page.getByText(/Gift card applied/)).toBeVisible();
    await expect(page.getByText(/Gift card ••/).first()).toBeVisible();
  });

  test("join Max Pass and see the referral code", async ({ page }) => {
    await signIn(page, "/en/pass");
    await page.getByRole("button", { name: /^Join for ₹/ }).click();
    await payInSheet(page);
    await expect(page.getByText(/^Member until/)).toBeVisible();
    await expect(page.getByText(/member-price shows left this month/)).toBeVisible();

    await page.goto("/en/refer");
    await expect(page.getByText(/^MAX[A-Z0-9]{5}$/)).toBeVisible();
    await page.goto("/en/me");
    await expect(page.getByText(/member-price films left this month/)).toBeVisible();
  });

  test("signed-out pages explain and offer sign-in", async ({ page }) => {
    for (const path of ["/en/club", "/hi/gift-cards", "/gu/pass"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
    }
    await page.goto("/en/club");
    await expect(page.getByText("5 points for every ₹100 you pay")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send code" })).toBeVisible();
  });
});
