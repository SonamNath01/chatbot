import { expect, test } from "@playwright/test";
import { freshMobile } from "./helpers";

test("Maxi files a complaint from a chat card", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("interval:opened", "1");
    localStorage.setItem("ivl:chat:greeted", "1");
  });
  await page.goto("/en");
  const panel = page.locator("[data-chat-panel]");
  await expect(async () => {
    await page.locator("[data-chat-launcher]").first().click();
    await expect(panel).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
  const box = panel.getByRole("textbox");
  await expect(box).toBeEnabled({ timeout: 25_000 });
  await box.fill("I want to raise a complaint");
  await box.press("Enter");

  const card = panel.getByTestId("chat-complaint").last();
  await expect(card).toBeVisible({ timeout: 25_000 });
  await card.getByRole("button", { name: "Sound or picture" }).click();
  await card.getByLabel("Describe the problem").fill("The picture was blurry for the whole film.");
  await card.getByLabel("Mobile or email for replies").fill(freshMobile());
  await card.getByRole("button", { name: "Send", exact: true }).click();
  await expect(card).toContainText(/Complaint MC-\d{4}-[A-Z0-9]{6}/);
  await expect(card).toContainText("Grievance officer:");
});
