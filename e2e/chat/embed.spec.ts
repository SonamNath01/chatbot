import { createServer } from "node:http";
import { devices, expect, test, type Page } from "@playwright/test";
import gu from "../../src/messages/chat/gu";
import { asRole, desktopOnly, sql } from "../admin/helpers";

test.setTimeout(120_000);
const WAIT = { timeout: 25_000 };
/** Real loopback servers on other ports: cross-origin parents that Chrome's local-network rules allow. */
const CLIENT = "http://127.0.0.1:3291";
const EVIL = "http://127.0.0.1:3292";

async function setOrigins(origins: string[], baseURL: string, page: Page) {
  const db = sql();
  await db`insert into settings (key, value) values ('embed', ${db.json({ origins })})
    on conflict (key) do update set value = excluded.value`;
  await db.end();
  await expect
    .poll(
      async () =>
        (await page.request.get(`${baseURL}/embed/chat`)).headers()["content-security-policy"],
      { timeout: 30_000 },
    )
    .toMatch(new RegExp(`frame-ancestors 'self'${origins.map((o) => ` ${o}`).join("")}(;|$)`));
  if (origins.length)
    await expect
      .poll(
        async () =>
          (
            await page.request.get(`${baseURL}/embed/chat?host=${encodeURIComponent(origins[0])}`)
          ).text(),
        { timeout: 30_000 },
      )
      .toContain("data-chat-launcher");
}

let clientHtml = "";
const servers = [
  createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end(clientHtml)),
  createServer((_, res) =>
    res
      .writeHead(200, { "content-type": "text/html" })
      .end(`<script>parent.frames[0].postMessage({ maxi: "open" }, "*")</script>`),
  ),
];
test.beforeAll(async ({}, info) => {
  if (desktopOnly(info)) return;
  await Promise.all(
    servers.map((s, i) => new Promise<void>((ok) => s.listen(3291 + i, "127.0.0.1", ok))),
  );
});

async function clientSite(page: Page, baseURL: string, attrs = "") {
  clientHtml = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;height:2000px;background:#eee">
    <h1>Partner site</h1>
    <script src="${baseURL}/maxi.js" ${attrs} async></script>
  </body></html>`;
  await page.goto(`${CLIENT}/`);
  return page.locator("iframe[data-maxi]");
}

test.beforeEach(({}, info) =>
  test.skip(desktopOnly(info), "Shares one settings row; phone size is checked inside"),
);

test.afterAll(async ({}, info) => {
  if (desktopOnly(info)) return;
  for (const s of servers) s.close();
  const db = sql();
  await db`delete from settings where key = 'embed'`;
  await db.end();
});

test("a site that isn't listed never shows Maxi", async ({ page, baseURL }) => {
  await setOrigins([], baseURL!, page);
  const frame = await clientSite(page, baseURL!);
  await page.waitForTimeout(4000);
  await expect(frame).toHaveCSS("visibility", "hidden");
  await expect(frame).toHaveCSS("pointer-events", "none");
});

test("a listed site gets the launcher, the chosen language, the API and strict messages", async ({
  page,
  browser,
  baseURL,
}) => {
  await setOrigins([CLIENT], baseURL!, page);
  const frame = await clientSite(page, baseURL!, 'data-lang="gu" data-theme="light"');
  await expect(frame).toHaveCSS("visibility", "visible", WAIT);
  await expect(frame).toHaveCSS("color-scheme", "normal");
  expect(await frame.getAttribute("src")).toContain(`host=${encodeURIComponent(CLIENT)}`);
  const inside = page.frameLocator("iframe[data-maxi]");
  await expect(inside.locator("html")).toHaveAttribute("data-chat-theme", "light");

  await page.evaluate(() => {
    const evil = document.createElement("iframe");
    evil.src = "http://127.0.0.1:3292/";
    document.body.appendChild(evil);
  });
  await page.waitForTimeout(1500);
  await expect(inside.locator("[data-chat-panel]")).toHaveCount(0);

  await page.evaluate(() => (window as unknown as { Maxi: { open(): void } }).Maxi.open());
  const panel = inside.locator("[data-chat-panel]");
  await expect(panel.getByRole("button", { name: gu.mx.actions.book })).toBeVisible(WAIT);
  const box = (await frame.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(420);
  expect(box.height).toBeGreaterThan(500);

  await page.evaluate(() => (window as unknown as { Maxi: { close(): void } }).Maxi.close());
  await expect.poll(async () => (await frame.boundingBox())?.width, WAIT).toBe(104);

  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const p = await phone.newPage();
  const f = await clientSite(p, baseURL!);
  await expect(f).toHaveCSS("visibility", "visible", WAIT);
  await p.evaluate(() => (window as unknown as { Maxi: { open(): void } }).Maxi.open());
  await expect(p.frameLocator("iframe[data-maxi]").locator("[data-chat-panel]")).toBeVisible(WAIT);
  await expect.poll(async () => (await f.boundingBox())?.width, WAIT).toBe(412);
  expect(await p.evaluate(() => document.documentElement.style.overflow)).toBe("hidden");
  await phone.close();
});

test("the embed refuses a parent it doesn't know", async ({ page, baseURL }) => {
  await setOrigins([CLIENT], baseURL!, page);
  await page.goto(`${baseURL}/embed/chat?host=${encodeURIComponent(EVIL)}`);
  await page.waitForTimeout(2000);
  await expect(page.locator("[data-chat-launcher]")).toHaveCount(0);
});

test("admin lists allowed sites and builds the install line", async ({ browser }, info) => {
  const db = sql();
  await db`delete from settings where key = 'embed'`;
  await db.end();
  const { ctx, page } = await asRole(browser, "admin", info);
  await page.goto("/admin/embed");
  await expect(page.getByRole("heading", { name: "Website widget" })).toBeVisible();
  await page.getByLabel("Add a site").fill("https://*.bad.test");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Save sites" }).click();
  await expect(page.getByText(/isn't a site address/).first()).toBeVisible();
  await page.getByRole("button", { name: "Remove https://*.bad.test" }).click();
  await page.getByLabel("Add a site").fill("https://www.client.test/home");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Save sites" }).click();
  await expect(page.getByRole("list", { name: "Allowed sites" })).toContainText(
    "https://www.client.test",
  );
  await expect(page.getByText("Unsaved changes")).toHaveCount(0, WAIT);
  await page.getByLabel("Language").selectOption("gu");
  await expect(page.locator("code").first()).toContainText('maxi.js" data-lang="gu" async');
  const check = sql();
  const [row] = await check`select value from settings where key = 'embed'`;
  await check.end();
  expect(row.value).toEqual({ origins: ["https://www.client.test"] });
  await ctx.close();
});
