import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { consented } from "@/lib/account/profile";
import { db, schema } from "@/db";
import { formatINR } from "@/lib/money";
import { fill, notifyCopy } from "@/lib/notify/copy";
import {
  sweepRatings,
  sweepRecovery,
  sweepRefundNotices,
  sweepReminders,
} from "@/lib/notify/account";
import { notify, template } from "@/lib/notify/send";
import { fmtIST, istDateKey } from "@/lib/time";
import { appUrl } from "@/lib/whatsapp/outbound";
import { cta } from "@/lib/whatsapp/payloads";
import { sweepWaitlist } from "./bookings";
import { getAccountSettings } from "./config";
import { diaryFor, prevMonthKey, monthKey } from "./diary";
import { addEntry, balances, settleLedger } from "./ledger";
import { rewardReferral } from "./referral";
import { sweepSiteAlerts } from "./site-alerts";
import { pkey, toProfile, type Profile } from "./profile";

const FREE_TICKET_PAISE = 25000;

const profilesWhere = async (cond: ReturnType<typeof sql>) =>
  (await db.select().from(schema.customerProfiles).where(cond).limit(2000)).map(toProfile);

async function lastPaidAt(phone: string) {
  const [r] = await db
    .select({ at: sql<Date | null>`max(${schema.bookings.createdAt})` })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.contactPhone, phone),
        inArray(schema.bookings.status, ["paid", "checked_in"]),
      ),
    );
  return r?.at ? new Date(r.at) : null;
}

/** "Follow a star": a followed cast member's film has started its run. */
export async function sweepStars(now = new Date()) {
  const fans = await profilesWhere(sql`jsonb_array_length(${schema.customerProfiles.follows}) > 0`);
  if (!fans.length) return 0;
  const films = await db
    .select({
      id: schema.films.id,
      slug: schema.films.slug,
      title: schema.films.title,
      cast: schema.films.cast,
    })
    .from(schema.films)
    .where(
      and(
        eq(schema.films.status, "now_showing"),
        sql`(select min(s.starts_at) from shows s where s.film_id = ${schema.films.id} and s.status = 'scheduled') > ${new Date(now.getTime() - 7 * 86400_000)}`,
      ),
    );
  let n = 0;
  for (const p of fans)
    for (const f of films) {
      const star = f.cast.slice(0, 10).find((c) => p.follows.includes(c.name))?.name;
      if (!star) continue;
      const t = notifyCopy(p.language);
      const url = `${appUrl()}/${p.language}/movies/${f.slug}`;
      const body = fill(t.star, { star, film: f.title });
      if (
        await notify({
          key: `star:${p.phone}:${f.id}`,
          kind: "star",
          language: p.language,
          phone: p.phone,
          wa: [cta({ body, text: t.seeShows, url })],
          template: template(
            "maxcinema_star_alert",
            p.language,
            [star, f.title],
            `${p.language}/movies/${f.slug}`,
          ),
          push: { title: fill(t.starTitle, { star }), body, url },
        })
      )
        n++;
    }
  return n;
}

async function suggestionFor(p: Profile) {
  const history = await db
    .select({
      genres: schema.films.genres,
      filmId: schema.films.id,
      cinemaId: schema.shows.cinemaId,
    })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
    .where(
      and(
        eq(schema.bookings.contactPhone, p.phone),
        inArray(schema.bookings.status, ["paid", "checked_in"]),
      ),
    )
    .orderBy(desc(schema.bookings.createdAt))
    .limit(20);
  const seen = new Set(history.map((h) => h.filmId));
  const tally = history
    .flatMap((h) => h.genres)
    .reduce<Record<string, number>>((m, g) => ((m[g] = (m[g] ?? 0) + 1), m), {});
  const showing = await db
    .select({
      id: schema.films.id,
      slug: schema.films.slug,
      title: schema.films.title,
      genres: schema.films.genres,
      rating: schema.films.rating,
    })
    .from(schema.films)
    .where(eq(schema.films.status, "now_showing"));
  const pick = showing
    .filter((f) => !seen.has(f.id))
    .sort(
      (a, b) =>
        b.genres.reduce((s, g) => s + (tally[g] ?? 0), 0) -
          a.genres.reduce((s, g) => s + (tally[g] ?? 0), 0) || (b.rating ?? 0) - (a.rating ?? 0),
    )[0];
  const cinemaId = p.prefs.cinemaId ?? history[0]?.cinemaId;
  const cinema = cinemaId
    ? await db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, cinemaId) })
    : null;
  return pick ? { film: pick, cinema: cinema?.name ?? "Max Cinema" } : null;
}

/** Win-back after 60 days away, only with the "personal suggestions" opt-in, at most every 60 days. */
export async function sweepWinback(now = new Date()) {
  const consenting = await profilesWhere(consented("personalisation"));
  const quiet: Profile[] = [];
  for (const p of consenting) {
    const last = await lastPaidAt(p.phone);
    if (last && last.getTime() < now.getTime() - 60 * 86400_000) quiet.push(p);
  }
  const period = Math.floor(now.getTime() / (60 * 86400_000));
  let n = 0;
  for (const p of quiet) {
    const s = await suggestionFor(p);
    if (!s) continue;
    const t = notifyCopy(p.language);
    const { points } = await balances(p.phone);
    const url = `${appUrl()}/${p.language}/movies/${s.film.slug}`;
    const body = fill(t.winback, { film: s.film.title, cinema: s.cinema, points });
    if (
      await notify({
        key: `winback:${p.phone}:${period}`,
        kind: "winback",
        language: p.language,
        phone: p.phone,
        wa: [cta({ body, text: t.seeShows, url })],
        template: template(
          "maxcinema_winback",
          p.language,
          [s.film.title, s.cinema],
          `${p.language}/movies/${s.film.slug}`,
        ),
        push: { title: t.winbackTitle, body, url },
      })
    )
      n++;
  }
  return n;
}

/** On the 1st (IST): last month's film diary with a nudge towards a free ticket. Personal opt-in only. */
export async function sweepDiary(now = new Date()) {
  if (istDateKey(now).slice(8) !== "01") return 0;
  const key = prevMonthKey(monthKey(now));
  const s = await getAccountSettings();
  const people = await profilesWhere(consented("personalisation"));
  const month = fmtIST(`${key}-15T12:00:00+05:30`, "MMMM");
  let n = 0;
  for (const p of people) {
    const d = await diaryFor(p.phone, key);
    const { points } = await balances(p.phone);
    const t = notifyCopy(p.language);
    const left = Math.max(0, Math.ceil(FREE_TICKET_PAISE / s.club.pointValuePaise) - points);
    const body = d.entries.length
      ? fill(t.diary, {
          month,
          films: d.entries.length,
          hours: Math.round(d.minutes / 6) / 10,
          points,
          left,
        })
      : fill(t.diaryNone, { month, points });
    const url = `${appUrl()}/${p.language}/me/diary?m=${key}`;
    if (
      await notify({
        key: `diary:${p.phone}:${key}`,
        kind: "diary",
        language: p.language,
        phone: p.phone,
        wa: [cta({ body, text: t.openDiary, url })],
        push: { title: fill(t.diaryTitle, { month }), body, url },
      })
    )
      n++;
  }
  return n;
}

/** Birthday points (once a year) and a message. */
export async function sweepBirthdays(now = new Date()) {
  const today = istDateKey(now);
  const s = await getAccountSettings();
  const people = await profilesWhere(sql`${schema.customerProfiles.birthday} = ${today.slice(5)}`);
  let n = 0;
  for (const p of people) {
    const added = await addEntry({
      kind: "points",
      phoneKey: pkey(p.phone),
      delta: s.club.birthdayPoints,
      reason: "birthday",
      key: `birthday:${p.phone}:${today.slice(0, 4)}`,
    });
    if (!added) continue;
    const t = notifyCopy(p.language);
    const body = fill(t.birthday, { points: s.club.birthdayPoints });
    await notify({
      key: `birthday:${p.phone}:${today.slice(0, 4)}`,
      kind: "birthday",
      language: p.language,
      phone: p.phone,
      wa: [cta({ body, text: t.myMax, url: `${appUrl()}/${p.language}/club` })],
      template: template(
        "maxcinema_birthday",
        p.language,
        [String(s.club.birthdayPoints)],
        `${p.language}/club`,
      ),
      push: { title: t.birthdayTitle, body, url: `${appUrl()}/${p.language}/club` },
    });
    n++;
  }
  return n;
}

/** Ends lapsed passes and reminds three days before the paid month runs out. */
export async function sweepPasses(now = new Date()) {
  const holders = await profilesWhere(
    sql`${schema.customerProfiles.pass} ->> 'status' in ('active','cancelled')`,
  );
  let n = 0;
  for (const p of holders) {
    const ends = new Date(p.pass!.renewsAt);
    if (ends <= now) {
      const expired = await db
        .update(schema.customerProfiles)
        .set({ pass: { ...p.pass!, status: "expired" }, updatedAt: new Date() })
        .where(
          and(
            eq(schema.customerProfiles.phoneKey, p.phoneKey),
            sql`${schema.customerProfiles.pass} ->> 'renewsAt' = ${p.pass!.renewsAt}`,
          ),
        )
        .returning({ id: schema.customerProfiles.phoneKey });
      n += expired.length;
    } else if (ends.getTime() - now.getTime() < 3 * 86400_000) {
      const t = notifyCopy(p.language);
      const body = fill(t.passEnding, { date: fmtIST(ends, "d MMM") });
      await notify({
        key: `pass-ending:${p.phone}:${p.pass!.renewsAt}`,
        kind: "pass_ending",
        language: p.language,
        phone: p.phone,
        wa: [cta({ body, text: t.myMax, url: `${appUrl()}/${p.language}/pass` })],
        push: { title: "Max Pass", body, url: `${appUrl()}/${p.language}/pass` },
      });
    }
  }
  return n;
}

/** Referral credits for friends whose first show has now been watched. */
export async function sweepReferrals(now = new Date()) {
  const friends = await profilesWhere(sql`${schema.customerProfiles.referredBy} is not null`);
  let n = 0;
  for (const f of friends) if (await rewardReferral(f.phone, now)) n++;
  return n;
}

/** Everything the account cron does. Each step is idempotent, so overlapping runs are harmless. */
export async function runAccountJobs(now = new Date()) {
  const out: Record<string, number | string> = {};
  const steps: [string, () => Promise<unknown>][] = [
    ["ledger", () => settleLedger().then((r) => r.restored)],
    ["reminders", () => sweepReminders(now)],
    ["refunds", () => sweepRefundNotices(now)],
    ["waitlist", () => sweepWaitlist()],
    ["recovery", () => sweepRecovery(now)],
    ["ratings", () => sweepRatings(now)],
    ["stars", () => sweepStars(now)],
    ["siteAlerts", () => sweepSiteAlerts(now)],
    ["winback", () => sweepWinback(now)],
    ["diary", () => sweepDiary(now)],
    ["birthdays", () => sweepBirthdays(now)],
    ["passes", () => sweepPasses(now)],
    ["referrals", () => sweepReferrals(now)],
  ];
  for (const [name, run] of steps)
    out[name] = await run()
      .then((v) => Number(v))
      .catch((e: Error) => `error: ${e.message.split("\n")[0].slice(0, 120)}`);
  return out;
}

export const formatPoints = (points: number, valuePaise: number) =>
  formatINR(points * valuePaise, { whole: true });
