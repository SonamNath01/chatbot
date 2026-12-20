import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fill, notifyCopy } from "@/lib/notify/copy";
import { notify, template } from "@/lib/notify/send";
import { appUrl } from "@/lib/whatsapp/outbound";
import { cta, localeFor } from "@/lib/whatsapp/payloads";

/**
 * Site's "tell me when bookings open" and re-release sign-ups (`site_alerts`, consent stored with
 * the wording shown). Each sign-up is messaged once, when its film (or, for "any classic", a
 * re-release) has a scheduled show ahead.
 */
export async function sweepSiteAlerts(now = new Date()) {
  const alerts = await db
    .select()
    .from(schema.siteAlerts)
    .where(and(eq(schema.siteAlerts.consent, true), isNull(schema.siteAlerts.sentAt)));
  if (!alerts.length) return 0;
  const open = await db
    .selectDistinct({
      id: schema.films.id,
      slug: schema.films.slug,
      title: schema.films.title,
      isReRelease: schema.films.isReRelease,
    })
    .from(schema.films)
    .innerJoin(schema.shows, eq(schema.shows.filmId, schema.films.id))
    .where(and(eq(schema.shows.status, "scheduled"), gt(schema.shows.startsAt, now)));
  const byId = new Map(open.map((f) => [f.id, f]));
  const classic = open.find((f) => f.isReRelease);
  let n = 0;
  for (const a of alerts) {
    const film = a.filmId ? byId.get(a.filmId) : a.kind === "re_release" ? classic : undefined;
    if (!film) continue;
    const l = localeFor(a.language as never);
    const t = notifyCopy(l);
    const path = `${l}/movies/${film.slug}`;
    const body = fill(a.kind === "re_release" ? t.reRelease : t.bookingsOpen, { film: film.title });
    const sent = await notify({
      key: `site-alert:${a.id}:${film.id}`,
      kind: a.kind,
      language: l,
      phone: a.mobile,
      wa: [cta({ body, text: t.seeShows, url: `${appUrl()}/${path}` })],
      template: template("maxcinema_bookings_open", l, [film.title], path),
      sms: `${body} ${appUrl()}/${path}`,
    });
    await db
      .update(schema.siteAlerts)
      .set({ sentAt: sql`now()` })
      .where(eq(schema.siteAlerts.id, a.id));
    if (sent) n++;
  }
  return n;
}
