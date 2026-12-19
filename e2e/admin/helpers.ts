import "dotenv/config";
import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";

export const ROLES = {
  admin: "admin@interval.test",
  manager: "manager.amd@interval.test",
  priya: "priya@interval.test",
  analyst: "analyst@interval.test",
} as const;
export type Role = keyof typeof ROLES;
const PASSWORD = process.env.SEED_STAFF_PASSWORD ?? "interval-demo-2026";

/** Admin specs run once, on the desktop project. Sign-in is rate-limited, so sessions are cached per role. */
export const desktopOnly = (info: TestInfo) => info.project.name !== "desktop";

export async function signInViaForm(page: Page, role: Role) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto("/admin/sign-in");
    await page.getByLabel("Email").fill(ROLES[role]);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    const ok = await page
      .waitForURL((u) => !u.pathname.endsWith("/sign-in"), { timeout: 8000 })
      .then(() => true)
      .catch(() => false);
    if (ok) return;
    if (!(await page.getByText(/too many attempts/i).isVisible())) break;
    await page.waitForTimeout(61_000);
  }
  throw new Error(`Couldn't sign in as ${role}`);
}

export async function asRole(browser: Browser, role: Role, info: TestInfo) {
  const file = path.join(
    os.tmpdir(),
    "interval-e2e-auth",
    `${new URL(info.project.use.baseURL ?? "http://x").port}-${role}.json`,
  );
  if (!fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs > 30 * 60_000) {
    info.setTimeout(info.timeout + 75_000);
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signInViaForm(page, role);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await ctx.storageState({ path: file });
    await ctx.close();
  }
  const ctx = await browser.newContext({ storageState: file });
  return { ctx, page: await ctx.newPage() };
}

export const sql = () => postgres(process.env.DATABASE_URL!, { max: 2, onnotice: () => {} });

export async function expectDenied(page: Page) {
  await expect(page.getByText("Not on your ticket.")).toBeVisible();
}
