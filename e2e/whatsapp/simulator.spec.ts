import { expect, test, type Locator, type Page } from "@playwright/test";

async function signIn(page: Page) {
  await page.goto("/admin/sign-in");
  await page.fill("#email", "admin@interval.test");
  await page.fill("#password", "interval-demo-2026");
  await page.click("button[type=submit]");
  await page.waitForURL(/\/admin(?!\/sign-in)/);
  await page.goto("/admin/whatsapp");
  await expect(page.getByText(/\+91 90000 \d{5}/)).toBeVisible();
}

const rows = (page: Page) => page.locator("[role=log] > ol > li");

async function settle(page: Page) {
  await expect(page.getByRole("status", { name: "Assistant is typing" })).toHaveCount(0, {
    timeout: 30_000,
  });
}

/** The first bot message after the latest user message that offers a tap. */
async function nextPrompt(page: Page): Promise<Locator> {
  const dirs = await rows(page).evaluateAll((els) => els.map((e) => e.getAttribute("data-dir")));
  for (let k = dirs.lastIndexOf("in") + 1; k < dirs.length; k++) {
    const li = rows(page).nth(k);
    if (
      await li
        .locator(
          "button[aria-haspopup=dialog], button:has-text('↩'), button:not([aria-label^='Inspect']):not(:has-text('Test')):not(:has-text('seat map')):not(:has-text('e-ticket'))",
        )
        .count()
    )
      return li;
  }
  throw new Error("No prompt to answer");
}

test("simulator books a ticket end to end with the test gateway", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Full booking runs once; mobile covers layout");
  await signIn(page);
  await page.getByRole("button", { name: /new chat/i }).click();
  await page.fill("#wa-sim-input", "/book");
  await page.keyboard.press("Enter");
  await expect(rows(page).first()).toHaveAttribute("data-dir", "in");
  await settle(page);

  for (let step = 0; step < 14; step++) {
    const pay = page.locator("[role=log] button", { hasText: "Test" });
    if (await pay.count()) break;
    const prompt = await nextPrompt(page);
    const list = prompt.locator("button[aria-haspopup=dialog]");
    if (await list.count()) {
      await list.first().click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible();
      await sheet.locator("input[type=radio]").first().check();
      await sheet.getByRole("button", { name: "Send", exact: true }).click();
    } else {
      const preferred = prompt.locator("button", { hasText: /Book these|Yes|Pay/ });
      await (
        (await preferred.count())
          ? preferred.first()
          : prompt.locator("button:not([aria-label^='Inspect'])").first()
      ).click();
    }
    await settle(page);
  }

  await page.locator("[role=log] button", { hasText: "Test" }).last().click();
  const gateway = page.getByRole("dialog", { name: "Interval test gateway" });
  await expect(gateway).toBeVisible();
  await gateway.getByRole("button", { name: "Pay with test card" }).click();
  await expect(gateway.getByRole("status")).toContainText("Paid.");
  await expect(page.locator("[role=log] img")).toBeVisible({ timeout: 20_000 });

  await rows(page)
    .last()
    .getByRole("button", { name: /^Inspect/ })
    .click();
  await expect(page.locator("pre")).toContainText('"messaging_product": "whatsapp"');
  await expect(page.getByRole("list", { name: "Payloads in order" })).toContainText("image");
});

test("simulator fits any width and marks messages read", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: /new chat/i }).click();
  await expect(page.getByText("Say hello.")).toBeVisible();
  await page.getByRole("button", { name: "Hi", exact: true }).click();
  await settle(page);
  await expect(rows(page)).not.toHaveCount(0);
  await expect(page.getByText("Read", { exact: true }).first()).toBeVisible();
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0) + 1);
});
