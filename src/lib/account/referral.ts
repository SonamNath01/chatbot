import "server-only";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hmac } from "@/lib/booking/tickets";
import { formatINR } from "@/lib/money";
import { fill, notifyCopy } from "@/lib/notify/copy";
import { notify } from "@/lib/notify/send";
import { appUrl } from "@/lib/whatsapp/outbound";
import { cta } from "@/lib/whatsapp/payloads";
import { getAccountSettings } from "./config";
import { addEntry } from "./ledger";
import { ensureProfile, getProfile, toProfile, updateProfile } from "./profile";

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A private, single-use credit code (redeemed like a gift card), derived so it is issued only once. */
export function rewardCode(seed: string) {
  const bytes = Buffer.from(hmac(`referral.${seed}`), "base64url");
  const r = Array.from(bytes.subarray(0, 12), (b) => ALPHA[b % 32]).join("");
  return `MAXG-${r.slice(0, 4)}-${r.slice(4, 8)}-${r.slice(8)}`;
}

const paidBefore = async (phone: string, exceptId: string) => {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.contactPhone, phone),
        inArray(schema.bookings.status, ["paid", "checked_in", "cancelled", "refunded"]),
        ne(schema.bookings.id, exceptId),
      ),
    );
  return (r?.n ?? 0) > 0;
};

/** A new customer links a friend's code before their first booking. */
export async function claimReferral(phone: string, code: string) {
  const me = await ensureProfile(phone);
  const clean = code.trim().toUpperCase();
  if (me.referredBy || me.referralCode === clean) return "already" as const;
  const owner = await db.query.customerProfiles.findFirst({
    where: eq(schema.customerProfiles.referralCode, clean),
  });
  if (!owner) return "unknown" as const;
  if (await paidBefore(phone, "00000000-0000-0000-0000-000000000000")) return "not_new" as const;
  await updateProfile(phone, { referredBy: clean });
  return "ok" as const;
}

/**
 * Both sides get a credit code once the friend's first booking has been watched. A first booking that
 * was cancelled earns nothing, so a booking refunded straight away can't farm credits.
 */
export async function rewardReferral(phone: string, now = new Date()) {
  const friend = await getProfile(phone);
  if (!friend?.referredBy) return false;
  const [first] = await db
    .select({ status: schema.bookings.status, endsAt: schema.shows.endsAt })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(
      and(
        eq(schema.bookings.contactPhone, friend.phone),
        inArray(schema.bookings.status, ["paid", "checked_in", "cancelled", "refunded"]),
      ),
    )
    .orderBy(asc(schema.bookings.createdAt))
    .limit(1);
  if (!first || !["paid", "checked_in"].includes(first.status) || first.endsAt > now) return false;
  const row = await db.query.customerProfiles.findFirst({
    where: eq(schema.customerProfiles.referralCode, friend.referredBy),
  });
  if (!row) return false;
  const referrer = toProfile(row);
  const { club } = await getAccountSettings();
  const amount = formatINR(club.referralRewardPaise, { whole: true });
  let paid = false;
  for (const [who, copyKey] of [
    [referrer, "referral"],
    [friend, "referralWelcome"],
  ] as const) {
    const code = rewardCode(`${friend.phone}.${who.phone}`);
    const added = await addEntry({
      kind: "gift_card",
      ref: code,
      delta: club.referralRewardPaise,
      reason: "referral",
      key: `referral:${friend.phone}:${who.phone}`,
    });
    if (!added) continue;
    paid = true;
    const t = notifyCopy(who.language);
    const body = fill(t[copyKey], { amount, code });
    await notify({
      key: `referral:${friend.phone}:${who.phone}`,
      kind: "referral",
      language: who.language,
      phone: who.phone,
      wa: [cta({ body, text: t.myMax, url: `${appUrl()}/${who.language}/me` })],
      sms: body,
    });
  }
  return paid;
}
