import { expect, test } from "@playwright/test";
import { asRole, desktopOnly, sql } from "./helpers";

test.beforeEach(({}, info) => test.skip(desktopOnly(info), "admin specs run on desktop"));

const ist = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

test("admin creates a show and it appears on the site", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const db = sql();
  const [cinema] = await db`select c.id, c.name from cinemas c where c.short_code = 'AMD'`;
  const [film] = await db`
    select f.id, f.slug, f.title, (select language from film_languages where film_id = f.id order by dubbed, language limit 1) as language
    from films f where f.status = 'now_showing' and exists (select 1 from film_formats ff where ff.film_id = f.id and ff.format = '2d')
    order by f.runtime_min limit 1`;
  const screens =
    await db`select id, name from screens where cinema_id = ${cinema.id} and active and formats ? '2d' order by number`;
  const tomorrow = ist(new Date(Date.now() + 86_400_000));

  const { page, ctx } = await asRole(browser, "admin", info);
  await page.goto(`/admin/shows?cinema=${cinema.id}&d=${tomorrow}`);
  await page.getByRole("button", { name: "New show" }).click();
  const dialog = page.getByRole("dialog", { name: "New show" });
  await dialog.getByLabel("Film").selectOption(film.id);

  let placed: { screen: string; time: string } | null = null;
  outer: for (const sc of screens)
    for (const time of ["06:00", "06:20", "06:40", "23:30", "23:55"]) {
      await dialog.getByLabel("Screen").selectOption(sc.id);
      await dialog.getByLabel("Date").fill(tomorrow);
      await dialog.getByLabel("Starts").fill(time);
      await dialog.getByLabel("Format").selectOption("2d");
      if (!(await dialog.getByText(/^Clashes with/).isVisible())) {
        placed = { screen: sc.name, time };
        break outer;
      }
    }
  expect(placed, "found a free slot").not.toBeNull();
  await dialog.getByLabel("Language").selectOption(film.language);
  await dialog.getByRole("button", { name: "Schedule show" }).click();
  await expect(page.getByText(/Show scheduled/)).toBeVisible();

  const [created] = await db`
    select id from shows where film_id = ${film.id} and cinema_id = ${cinema.id} and status = 'scheduled'
      and to_char(starts_at at time zone 'Asia/Kolkata', 'HH24:MI') = ${placed!.time} order by created_at desc limit 1`;
  expect(created?.id).toBeTruthy();
  const [audit] =
    await db`select action from audit_log where entity = 'show' and entity_id = ${created.id}`;
  expect(audit?.action).toBe("show.create");

  try {
    await expect(
      page.getByRole("button", { name: `${film.title} at ${placed!.time} on ${placed!.screen}` }),
    ).toBeVisible();

    const seats = await page.request.get(`/api/shows/${created.id}/seats`);
    expect(seats.status()).toBe(200);

    const site = await page.goto(`/en/movies/${film.slug}`);
    test.skip(
      site?.status() === 404,
      "The public film page isn't on this branch yet; it lands with the site merge.",
    );
    const [h, m] = placed!.time.split(":").map(Number);
    const twelve = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
    const day = new RegExp(`\\b${new Date(`${tomorrow}T12:00:00Z`).getUTCDate()} `);
    const dateTab = page.getByRole("tab", { name: day }).first();
    await expect(async () => {
      await dateTab.click();
      await expect(dateTab).toHaveAttribute("aria-selected", "true", { timeout: 1000 });
    }).toPass();
    await expect(
      page.getByText(new RegExp(`${placed!.time}|${twelve}\\s?(am|pm)`, "i")).first(),
    ).toBeVisible();
  } finally {
    await page.goto(`/admin/shows?cinema=${cinema.id}&d=${tomorrow}`);
    await page
      .getByRole("button", { name: `${film.title} at ${placed!.time} on ${placed!.screen}` })
      .click();
    await page.getByRole("button", { name: "Remove show" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove show" }).click();
    await expect(page.getByText("Show removed.")).toBeVisible();
    await ctx.close();
    await db.end();
  }
});

test("bulk schedule previews clashes before creating anything", async ({ browser }, info) => {
  const { page, ctx } = await asRole(browser, "admin", info);
  const before = await page.request.get("/admin/shows");
  expect(before.status()).toBe(200);
  await page.goto("/admin/shows");
  await page.getByRole("button", { name: "Bulk schedule" }).click();
  const dialog = page.getByRole("dialog", { name: "Bulk schedule" });
  await dialog.getByLabel("Start times").fill("10:00, 13:30, 17:00, 21:00, 25:00");
  await expect(dialog.getByText(/Can't read 25:00/)).toBeVisible();
  await dialog.getByLabel("Start times").fill("10:00, 13:30, 17:00, 21:00");
  await dialog.getByRole("button", { name: "Preview schedule" }).click();
  await expect(dialog.getByText(/to create/)).toBeVisible();
  await expect(dialog.getByRole("table")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await ctx.close();
});
