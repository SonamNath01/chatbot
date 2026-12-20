import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { joinWaitlist } from "@/lib/account/bookings";
import { normaliseGiftCode } from "@/lib/account/codes";
import { getAccountSettings, reviewUrlFor } from "@/lib/account/config";
import { balance, balances, passFilmsLeft } from "@/lib/account/ledger";
import { getProfile } from "@/lib/account/profile";
import { RESUME_PATTERN, verifyResume } from "@/lib/account/resume";
import { recordConsent } from "@/lib/care/consent";
import { formatINR } from "@/lib/money";
import { fill, notifyCopy } from "@/lib/notify/copy";
import { fmtIST } from "@/lib/time";
import type { Inbound } from "./inbound";
import { appUrl } from "./outbound";
import { cta, decodeReplyId, localeFor, text, type WAMessage } from "./payloads";

type Conversation = typeof schema.conversations.$inferSelect;

const BALANCE = /^(my\s*max|points?|balance|wallet|पॉइंट|पॉइंट्स|बैलेंस|वॉलेट|પોઇન્ટ|બેલેન્સ|વૉલેટ)\s*[?.!]*$/i;
const STOP = /^(stop|stop all|unsubscribe|रोको|बंद करो|બંધ કરો)\s*[.!]*$/i;
const WAITLIST = /^(waitlist|wait\s*list|notify me|वेटलिस्ट|वेट लिस्ट|વેઇટલિસ્ટ|વેટ લિસ્ટ)\s*[?.!]*$/i;
const CARRY = [
  "cityId",
  "filmId",
  "cinemaId",
  "date",
  "fromMinute",
  "toMinute",
  "showId",
  "count",
  "category",
] as const;

/**
 * Account flows the bot engine doesn't know about, answered before the turn runs: post-show
 * ratings, website → WhatsApp resume links, points/wallet/gift-card balances and the waitlist.
 * Returns null to let the normal Maxi turn handle the message.
 */
export async function accountReply(m: Inbound, conv: Conversation): Promise<WAMessage[] | null> {
  const l = localeFor(conv.language);
  const t = notifyCopy(l);
  const phone = `+${m.from}`;

  if (m.kind === "reply") {
    const d = decodeReplyId(m.replyId, m.title);
    if (d.action?.type !== "rate") return null;
    const { b, s } = d.action.payload as { b?: string; s?: number };
    if (typeof b !== "string" || ![1, 3, 5].includes(Number(s))) return null;
    const booking = await db.query.bookings
      .findFirst({ where: eq(schema.bookings.id, b) })
      .catch(() => null);
    if (!booking || booking.contactPhone?.replace(/\D/g, "") !== m.from) return null;
    await db
      .insert(schema.showRatings)
      .values({ bookingId: b, score: Number(s) })
      .onConflictDoNothing();
    if (Number(s) < 4) return text(t.ratingThanksBad);
    const cinema = await db
      .select({ slug: schema.cinemas.slug })
      .from(schema.shows)
      .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
      .where(eq(schema.shows.id, booking.showId));
    return text(
      fill(t.ratingThanksGood, {
        url: reviewUrlFor(await getAccountSettings(), cinema[0]?.slug ?? ""),
      }),
    );
  }
  if (m.kind !== "text") return null;
  const body = m.text.trim();

  if (STOP.test(body)) {
    await recordConsent([phone], { marketing: false }, "whatsapp");
    await db
      .update(schema.siteAlerts)
      .set({ consent: false })
      .where(eq(schema.siteAlerts.mobile, phone));
    return text(t.stopped);
  }

  if (RESUME_PATTERN.test(body)) {
    const r = verifyResume(body);
    if (!r || "expired" in r) return text(t.resumeExpired);
    const web = await db.query.conversations.findFirst({
      where: eq(schema.conversations.id, r.conversationId),
    });
    if (!web || web.channel !== "web") return text(t.resumeExpired);
    const ctx = web.context as Record<string, unknown>;
    const carried = Object.fromEntries(CARRY.filter((k) => ctx[k] != null).map((k) => [k, ctx[k]]));
    await db
      .update(schema.conversations)
      .set({
        language: web.language,
        context: sql`${schema.conversations.context} || ${JSON.stringify({ ...carried, resumedFrom: web.id })}::jsonb`,
      })
      .where(eq(schema.conversations.id, conv.id));
    const film =
      typeof ctx.filmId === "string"
        ? await db.query.films.findFirst({ where: eq(schema.films.id, ctx.filmId) })
        : null;
    const wt = notifyCopy(web.language);
    return text(film ? fill(wt.resumeHello, { film: film.title }) : wt.resumeNone);
  }

  const gift = body.match(/MAXG[\s-]*[A-Z0-9]{4}[\s-]*[A-Z0-9]{4}[\s-]*[A-Z0-9]{4}/i);
  if (gift) {
    const code = normaliseGiftCode(gift[0]);
    const left = code ? await balance("gift_card", code) : 0;
    const known =
      code &&
      (await db.query.accountLedger.findFirst({ where: eq(schema.accountLedger.ref, code) }));
    return text(
      known
        ? fill(t.giftBalance, { code: code!, amount: formatINR(Math.max(0, left)) })
        : t.giftUnknown,
    );
  }

  if (BALANCE.test(body)) {
    const s = await getAccountSettings();
    const [{ points, walletPaise }, profile] = await Promise.all([
      balances(phone),
      getProfile(phone),
    ]);
    const pass =
      profile?.pass && profile.pass.status !== "expired"
        ? fill(t.balancePass, { left: await passFilmsLeft(phone, s) })
        : "";
    return [
      cta({
        body: fill(t.balance, {
          points,
          pointsValue: formatINR(points * s.club.pointValuePaise, { whole: true }),
          wallet: formatINR(walletPaise),
          pass,
        }),
        text: t.myMax,
        url: `${appUrl()}/${l}/me`,
      }),
    ];
  }

  const ctx = conv.context as { showId?: string; count?: number };
  if (WAITLIST.test(body) && ctx.showId) {
    const seats = Math.min(10, Math.max(1, ctx.count ?? 2));
    const full = await joinWaitlist(phone, ctx.showId, seats).then(
      () => true,
      (e) => {
        if ((e as { code?: string }).code !== "INVALID_STATE") throw e;
        return false;
      },
    );
    if (!full)
      return [
        cta({
          body: t.waitlistOpen,
          text: t.waitlistOpenCta,
          url: `${appUrl()}/${l}/book/${ctx.showId}`,
        }),
      ];
    const show = await db
      .select({ title: schema.films.title, startsAt: schema.shows.startsAt })
      .from(schema.shows)
      .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
      .where(eq(schema.shows.id, ctx.showId));
    return text(
      fill(t.waitlistJoined, {
        film: show[0]?.title ?? "",
        time: fmtIST(show[0]?.startsAt ?? new Date(), "h:mm a"),
        n: seats,
      }),
    );
  }
  return null;
}
