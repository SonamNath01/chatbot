import { expect, test } from "@playwright/test";
import { asRole, desktopOnly, expectDenied } from "../admin/helpers";

test.describe.configure({ mode: "serial" });

test("complaints desk: filter, open, note, acknowledge, propose", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const { page, ctx } = await asRole(browser, "admin", info);
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/admin/complaints?view=all&range=90");
  await expect(page.getByRole("heading", { name: "Complaints" })).toBeVisible();
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Complaints" }),
  ).toBeVisible();
  const row = page.getByRole("link", { name: "MC-2612-P3XH8T" });
  await expect(row).toBeVisible();
  await row.click();

  await expect(page.getByText("English (machine translation)")).toBeVisible();
  await expect(page.getByText("There was popcorn and empty bottles")).toBeVisible();
  await page.getByLabel("Internal note").fill("Checked with the screen 2 usher.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(
    page.locator("ol p", { hasText: "Checked with the screen 2 usher." }).last(),
  ).toBeVisible();

  const ack = page.getByRole("button", { name: "Acknowledge" });
  if (await ack.isVisible()) {
    await ack.click();
    await expect(page.getByText("Acknowledged", { exact: true }).first()).toBeVisible();
  }
  await page
    .getByLabel("Note for the customer")
    .fill("We're sorry. The screen is cleaned after every show from now on.");
  await page.getByRole("button", { name: "Propose" }).click();
  await expect(page.getByRole("button", { name: "Approve apology" })).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test("report, officer and privacy desk", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const { page, ctx } = await asRole(browser, "admin", info);
  await page.goto("/admin/complaints/report");
  await expect(page.getByRole("heading", { name: "Grievance report" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download CSV" })).toHaveAttribute(
    "href",
    /month=\d{4}-\d{2}/,
  );

  await page.goto("/admin/complaints/officer");
  const hours = page.getByLabel("Hours");
  const next = (await hours.inputValue()).includes("7 pm")
    ? "Mon–Sat, 10 am – 8 pm"
    : "Mon–Sat, 10 am – 7 pm";
  await hours.fill(next);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The site shows the new details now.")).toBeVisible();
  await page.goto("/en/complaints");
  await expect(page.locator("main").getByText(next)).toBeVisible();

  await page.goto("/admin/privacy");
  await expect(page.getByRole("heading", { name: "Privacy desk" })).toBeVisible();
  await page.getByRole("button", { name: /PR-2612-A4KD7Q/ }).click();
  await page.getByLabel("Status").selectOption("in_progress");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Consent log" })).toBeVisible();
  await ctx.close();
});

test("box office can't open the privacy desk", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const { page, ctx } = await asRole(browser, "priya", info);
  await page.goto("/admin/privacy");
  await expectDenied(page);
  await page.goto("/admin/complaints/officer");
  await expect(page.getByText("Only a super admin can change these.")).toBeVisible();
  await ctx.close();
});
