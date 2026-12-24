import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { verifyPhone } from "./helpers";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
test.afterAll(() => sql.end());

/** A show far enough ahead to be cancellable, in a large hall with plenty of free seats. */
async function freshShow(page: Page) {
  const rows = await sql<{ id: string }[]>`
    select s.id from shows s
    where s.status = 'scheduled' and s.starts_at > now() + interval '6 hours' and s.starts_at < now() + interval '5 days'
      and (select count(*) from seats where screen_id = s.screen_id) >= 200
    order by random() limit 8`;
  for (const { id } of rows) {
    const map = await (await page.request.get(`/api/shows/${id}/seats`)).json();
    if (map.seats.filter((s: { state: string }) => s.state === "available").length > 40)
      return id as string;
  }
  throw new Error("No show with free seats");
}

const phone = () => `98${String(Date.now()).slice(-8)}`;

async function quiet(page: Page) {
  await page.addInitScript(() => localStorage.setItem("ivl:chat:greeted", "1"));
}

async function pickBest(page: Page, showId: string, count = 2) {
  await page.goto(`/en/book/${showId}`);
  await expect(page.locator("html")).toHaveAttribute("data-house", "down");
  await page.locator('[data-seat-id][aria-label$="available"]').first().waitFor();
  for (let i = 2; i < count; i++)
    await page.getByRole("button", { name: "Increase Seats" }).click();
  await page.getByRole("button", { name: "Best available", exact: true }).last().click();
  await expect(page.locator('[data-seat-id][aria-checked="true"]')).toHaveCount(count);
}

async function bookAndPay(page: Page, showId: string, contact = phone()) {
  await pickBest(page, showId);
  await page
    .getByRole("button", { name: /Continue/ })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  if (await dialog.isVisible().catch(() => false))
    await dialog.getByRole("button", { name: "Continue anyway" }).click();
  await page.waitForURL(/\/checkout$/);
  await expect(page.getByText(/Tickets × 2/)).toBeVisible();
  await page.getByRole("button", { name: "Increase Interval Combo quantity" }).click();
  await expect(page.getByText("Interval Combo × 1")).toBeVisible();
  await page.getByLabel("Mobile number").fill(contact);
  await verifyPhone(page);
  await page.getByLabel(/I agree to the booking terms/).check();
  await page
    .getByRole("button", { name: /^Pay ₹/ })
    .filter({ visible: true })
    .first()
    .click();
  const review = page.getByRole("dialog", { name: "Check before you pay" });
  await expect(review.getByText("How would you like to pay?")).toBeVisible();
  await review.getByRole("button", { name: /^Pay ₹/ }).click();
  const sheet = page.getByRole("dialog", { name: "Test payment" });
  await expect(sheet.getByText("Test card")).toBeVisible();
  await sheet.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.waitForURL(/\/en\/bookings\/[0-9a-f-]{36}\?t=/);
  await expect(page.getByRole("heading", { name: "Lights up. Enjoy the show." })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-house", "up");
  const url = new URL(page.url());
  const view = await (
    await page.request.get(
      `/api/bookings/${url.pathname.split("/").pop()}?t=${encodeURIComponent(url.searchParams.get("t")!)}`,
    )
  ).json();
  return { code: view.booking.code as string, contact, url: page.url() };
}

test("full booking: seats, checkout, test payment, e-ticket with QR", async ({ page }) => {
  await quiet(page);
  const showId = await freshShow(page);
  const { url } = await bookAndPay(page, showId);
  await expect(page.getByRole("img", { name: /QR code for booking IV/ })).toBeVisible();
  const token = new URL(url).searchParams.get("t")!;
  const id = new URL(url).pathname.split("/").pop()!;
  const pdf = await page.request.get(`/api/tickets/${id}/pdf?t=${encodeURIComponent(token)}`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  const ics = await page.request.get(`/api/tickets/${id}/ics?t=${encodeURIComponent(token)}`);
  expect(await ics.text()).toContain("BEGIN:VEVENT");
  const stranger = await page.context().browser()!.newContext();
  expect(
    (await stranger.request.get(`${new URL(url).origin}/api/tickets/${id}/pdf`)).status(),
  ).toBe(404);
  await stranger.close();
});

test("cancel shows the exact refund before confirming, then voids the stub", async ({ page }) => {
  await quiet(page);
  const showId = await freshShow(page);
  const { url } = await bookAndPay(page, showId);
  const id = new URL(url).pathname.split("/").pop()!;
  const quote = (
    await (
      await page.request.get(
        `/api/bookings/${id}?t=${encodeURIComponent(new URL(url).searchParams.get("t")!)}`,
      )
    ).json()
  ).cancellation;
  expect(quote.allowed).toBe(true);
  const amount = `₹${(quote.refundPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: quote.refundPaise % 100 ? 2 : 0 })}`;
  await page.getByRole("button", { name: "Cancel booking" }).click();
  const dialog = page.getByRole("dialog", { name: "Cancel this booking?" });
  await expect(dialog.getByText(amount, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: `Cancel and refund ${amount}` }).click();
  await expect(page.getByRole("heading", { name: "Booking cancelled." })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: `Refund ${amount}` })).toBeVisible();
  await expect(page.getByText("Refunded", { exact: true })).toBeVisible();
});

test("booking look-up by ID and phone", async ({ page }) => {
  await quiet(page);
  const showId = await freshShow(page);
  const { code, contact } = await bookAndPay(page, showId);
  const guest = await page
    .context()
    .browser()!
    .newContext({ baseURL: new URL(page.url()).origin });
  const p = await guest.newPage();
  await quiet(p);
  await p.goto("/en/bookings/lookup");
  await p.getByLabel("Booking ID").fill(code);
  await p.getByLabel("Phone or email used to book").fill("9000000000");
  await p.getByRole("button", { name: "Find booking" }).click();
  await expect(p.getByRole("alert").filter({ hasText: "No booking matches" })).toBeVisible();
  await p.getByLabel("Phone or email used to book").fill(contact);
  await p.getByRole("button", { name: "Find booking" }).click();
  await p.waitForURL(/\/en\/bookings\/[0-9a-f-]{36}\?t=/);
  await expect(p.getByText(code).first()).toBeVisible();
  await expect(p.getByRole("img", { name: /QR code for booking/ })).toBeVisible();
  await guest.close();
});

test("hold contention: a second browser sees the seat taken live", async ({ page, browser }) => {
  await quiet(page);
  const showId = await freshShow(page);
  const base = test.info().project.use.baseURL!;
  const other = await browser.newContext({ baseURL: base });
  const watcher = await other.newPage();
  await quiet(watcher);
  await watcher.goto(`/en/book/${showId}`);
  await watcher.locator('[data-seat-id][aria-label$="available"]').first().waitFor();

  await pickBest(page, showId, 2);
  const seatId = await page
    .locator('[data-seat-id][aria-checked="true"]')
    .first()
    .getAttribute("data-seat-id");
  const seen = watcher.locator(`[data-seat-id="${seatId}"]`);
  await expect(seen).toHaveAttribute("aria-label", /held by another guest/, { timeout: 5000 });
  await seen.dispatchEvent("click");
  await expect(seen).toHaveAttribute("aria-checked", "false");
  const hold = await other.request.post("/api/holds", {
    data: { showId, seatIds: [seatId] },
    headers: { origin: base },
  });
  expect(hold.status()).toBe(409);
  await other.close();
});

test("seat map works from the keyboard with spoken labels", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "keyboard path");
  await quiet(page);
  const showId = await freshShow(page);
  await page.goto(`/en/book/${showId}`);
  const start = page.locator('[data-seat-id][tabindex="0"]');
  await start.focus();
  await expect(start).toHaveAttribute(
    "aria-label",
    /^Row [A-Z], seat \d+, \w[\w ]*, ₹[\d,]+, available$/,
  );
  await page.keyboard.press("Space");
  await expect(page.locator('[data-seat-id][aria-checked="true"]')).toHaveCount(1);
  await expect(page.getByRole("timer").filter({ visible: true })).toHaveAttribute(
    "aria-label",
    /^Seats held for [78] minutes/,
  );
  await page.keyboard.press("Space");
  await expect(page.locator('[data-seat-id][aria-checked="true"]')).toHaveCount(0);
});

test("signing in with a phone OTP lists the bookings made with that number", async ({
  page,
  browser,
}) => {
  await quiet(page);
  const { contact, url } = await bookAndPay(page, await freshShow(page));
  const id = new URL(url).pathname.split("/").pop();
  const ctx = await browser.newContext();
  const me = await ctx.newPage();
  await me.goto("/en/bookings");
  await me.getByLabel("Phone or email", { exact: true }).fill(contact);
  await me.getByRole("button", { name: "Send code" }).click();
  const otp = me.getByLabel(/Code sent to/);
  await expect(otp).toBeVisible();
  const [v] = await sql<{ value: string }[]>`
    select value from verification where identifier = ${`phone-number-otp-+91${contact}`}
    order by created_at desc limit 1`;
  await otp.fill(v.value.split(":")[0]);
  await me.getByRole("button", { name: "Sign in" }).click();
  await expect(me.getByRole("heading", { name: "Your tickets." })).toBeVisible();
  await expect(me.locator(`main a[href^="/en/bookings/${id}"]`)).toBeVisible();
  await ctx.close();
});
