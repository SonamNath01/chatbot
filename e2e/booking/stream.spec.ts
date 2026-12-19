import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { verifyPhone } from "./helpers";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
test.afterAll(() => sql.end());

async function freshShow(page: Page) {
  const rows = await sql<{ id: string }[]>`
    select s.id from shows s
    where s.status = 'scheduled' and s.starts_at > now() + interval '8 hours' and s.starts_at < now() + interval '5 days'
      and (select count(*) from seats where screen_id = s.screen_id) >= 200
    order by random() limit 8`;
  for (const { id } of rows) {
    const map = await (await page.request.get(`/api/shows/${id}/seats`)).json();
    if (map.seats.filter((s: { state: string }) => s.state === "available").length > 40) return id;
  }
  throw new Error("No show with free seats");
}

async function toCheckout(page: Page, count: number) {
  await page.addInitScript(() => localStorage.setItem("ivl:chat:greeted", "1"));
  await page.goto(`/en/book/${await freshShow(page)}`);
  await page.locator('[data-seat-id][aria-label$="available"]').first().waitFor();
  for (let i = 2; i < count; i++)
    await page.getByRole("button", { name: "Increase Seats" }).click();
  await page.getByRole("button", { name: "Best available", exact: true }).last().click();
  await expect(page.locator('[data-seat-id][aria-checked="true"]')).toHaveCount(count);
  await expect(page.locator(".bk-detail-hints")).toHaveText(
    /Great view|Close to the screen|Back row|On the aisle|Side view/,
  );
  await page
    .getByRole("button", { name: /Continue/ })
    .filter({ visible: true })
    .first()
    .click();
  const warn = page.getByRole("dialog");
  if (await warn.isVisible().catch(() => false))
    await warn.getByRole("button", { name: "Continue anyway" }).click();
  await page.waitForURL(/\/checkout$/);
  await page.getByLabel("Mobile number").fill(`97${String(Date.now()).slice(-8)}`);
  await verifyPhone(page);
  await page.getByLabel(/I agree to the booking terms/).check();
  await page
    .getByRole("button", { name: /^Pay ₹/ })
    .filter({ visible: true })
    .first()
    .click();
  return page.getByRole("dialog", { name: "Check before you pay" });
}

test("pay at the counter reserves the seats and says what to pay", async ({ page }) => {
  const review = await toCheckout(page, 2);
  await review.getByText("Reserve now, pay at the counter").click();
  await review.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.waitForURL(/\/en\/bookings\/[0-9a-f-]{36}\?t=/);
  await expect(page.getByRole("heading", { name: "Reserved. Pay at the counter." })).toBeVisible();
});

test("split with friends: a friend pays their share from the link", async ({ page, browser }) => {
  const review = await toCheckout(page, 2);
  await review.getByText("Split with friends").click();
  await review.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.waitForURL(/\/en\/bookings\/[0-9a-f-]{36}\?t=/);
  await expect(page.getByRole("heading", { name: "Waiting for your friends." })).toBeVisible();
  const links = page.getByRole("link", { name: "Send on WhatsApp" });
  await expect(links).toHaveCount(2);
  const urls = await links.evaluateAll((els) =>
    els.map(
      (a) =>
        decodeURIComponent((a as HTMLAnchorElement).href).match(
          /https?:\/\/\S+\/book\/share\/\S+/,
        )![0],
    ),
  );
  const friend = await (await browser.newContext()).newPage();
  for (const url of urls) {
    await friend.goto(url);
    await friend.getByRole("button", { name: /^Pay ₹/ }).click();
    const sheet = friend.getByRole("dialog", { name: "Test payment" });
    await sheet.getByRole("button", { name: /^Pay ₹/ }).click();
    await expect(friend.getByText(/You've paid your share|Everyone has paid/)).toBeVisible();
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: "Lights up. Enjoy the show." })).toBeVisible();
});

test("partial cancellation refunds only the chosen seat", async ({ page }) => {
  const review = await toCheckout(page, 3);
  await review.getByRole("button", { name: /^Pay ₹/ }).click();
  await page
    .getByRole("dialog", { name: "Test payment" })
    .getByRole("button", { name: /^Pay ₹/ })
    .click();
  await page.waitForURL(/\/en\/bookings\/[0-9a-f-]{36}\?t=/);
  await page.getByRole("button", { name: "Cancel booking" }).click();
  const dialog = page.getByRole("dialog", { name: "Cancel this booking?" });
  const seats = dialog.getByRole("group", { name: "Which seats?" }).getByRole("button");
  await seats.nth(0).click();
  await seats.nth(1).click();
  await expect(dialog.getByText("The rest of your booking stays as it is.")).toBeVisible();
  await dialog.getByRole("button", { name: /^Cancel and refund/ }).click();
  await expect(page.getByText(/^Cancelled [A-Z]\d+$/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lights up. Enjoy the show." })).toBeVisible();
});

test("events, deals and private screening enquiry", async ({ page }) => {
  await page.goto("/en/book/events");
  await expect(page.getByRole("heading", { name: "Live on the big screen" })).toBeVisible();
  await expect(page.getByText("Cricket").first()).toBeVisible();
  await page.goto("/en/book/deals");
  await expect(page.getByRole("heading", { name: "Last-minute deals" })).toBeVisible();
  await page.goto("/en/book/private");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Your name").first()).toBeVisible();
  await page.getByLabel("Your name").fill("Riya Shah");
  await page.getByLabel("Mobile number").fill("9825012345");
  await page.getByLabel("Number of guests").fill("40");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Your reference is MXE-\d{6}/ }),
  ).toBeVisible();
});
