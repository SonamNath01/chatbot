import { expect, test } from "@playwright/test";
import { freshMobile } from "./helpers";

test("raise a complaint, then track it and see the officer", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/en/complaints");
  await expect(page.getByRole("heading", { name: "Tell us what went wrong" })).toBeVisible();
  await expect(page.locator("main").getByText("Grievance officer", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByText("Pick what it's about.")).toBeVisible();

  await page.getByRole("button", { name: "Food and drinks" }).click();
  await page.getByLabel("What happened?").fill("The popcorn was stale and the nachos were cold.");
  await page.getByLabel("Mobile", { exact: true }).fill(freshMobile());
  await page.getByRole("button", { name: "Send complaint" }).click();
  const ref = page.getByTestId("complaint-ref");
  await expect(ref).toHaveText(/^MC-\d{4}-[A-Z0-9]{6}$/);
  const code = await ref.textContent();

  await page.getByRole("link", { name: "Track this complaint" }).click();
  const status = page.getByTestId("complaint-status");
  await expect(status).toContainText(code!);
  await expect(status).toContainText("Received");
  expect(errors).toEqual([]);
});

test("safety reports can be anonymous", async ({ page }) => {
  await page.goto("/en/safety");
  await page.getByRole("switch", { name: "Stay anonymous" }).check();
  await page
    .getByLabel("What happened, where and when?")
    .fill("Someone kept following me near screen 3 after the late show.");
  await page.getByRole("button", { name: "Send privately" }).click();
  await expect(page.getByTestId("complaint-done")).toContainText("keep this reference");
});

test("ticket check says when a ticket isn't valid", async ({ page }) => {
  await page.goto("/en/ticket-check");
  await page.getByLabel("Booking ID or ticket code").fill("IVZZZZZZ");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByTestId("ticket-result")).toContainText("Not valid");
});

test("footer links to every care page, in Gujarati too", async ({ page }) => {
  await page.goto("/gu");
  const footer = page.locator("[data-site-footer]");
  for (const href of ["complaints", "track", "ticket-check", "privacy", "my-data", "safety"])
    await expect(footer.locator(`a[href="/gu/${href}"]`)).toHaveCount(1);
  await footer.locator('a[href="/gu/complaints"]').click();
  await expect(page.getByRole("heading", { name: "અમને કહો શું ખોટું થયું" })).toBeVisible();
});
