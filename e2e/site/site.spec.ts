import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("interval:opened", "1"));
});

test("home → film → showtime chip lands on the booking page", async ({ page }) => {
  await page.goto("/en");
  const film = page.locator('#now a[href^="/en/movies/"]:not([href*="#"])').first();
  const href = await film.getAttribute("href");
  expect(href).toMatch(/^\/en\/movies\/[a-z0-9-]+$/);
  await film.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const chip = page.locator('#showtimes a[href^="/en/book/"]').first();
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  await expect(page).toHaveURL(/\/en\/book\/[0-9a-f-]{36}$/);
});

test("search tolerates typos and transliteration", async ({ page }) => {
  await page.goto("/en/movies");
  const search = page.getByRole("searchbox");
  await search.fill("ramayan");
  await expect(page.getByRole("link", { name: /Ramayana/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Dune/ })).toHaveCount(0);
  await search.fill("रामायण");
  await expect(page.getByRole("link", { name: /Ramayana/ }).first()).toBeVisible();
  await search.fill("zzzzqq");
  await expect(page.getByRole("link", { name: /Ramayana/ })).toHaveCount(0);
});

test("language switch keeps the page and persists", async ({ page, isMobile }) => {
  await page.goto("/en/cinemas");
  if (isMobile) await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("link", { name: "ગુજરાતી" }).first().click();
  await expect(page).toHaveURL(/\/gu\/cinemas$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "gu");
  await page.goto("/");
  await expect(page).toHaveURL(/\/gu$/);
});
