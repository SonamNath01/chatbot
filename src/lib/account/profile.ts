import "server-only";
import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ConsentPurpose } from "@/db/tables/account";
import { isUniqueViolation } from "@/lib/booking/holds";

export type Profile = typeof schema.customerProfiles.$inferSelect;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const randomCode = (n: number) =>
  Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export const getProfile = async (phone: string) =>
  (await db.query.customerProfiles.findFirst({
    where: eq(schema.customerProfiles.phone, phone),
  })) ?? null;

/** Creates the profile the first time a number signs in. Every number is a Max Club member. */
export async function ensureProfile(phone: string): Promise<Profile> {
  const existing = await getProfile(phone);
  if (existing) return existing;
  try {
    await db
      .insert(schema.customerProfiles)
      .values({ phone, referralCode: `MAX${randomCode(5)}` })
      .onConflictDoNothing({ target: schema.customerProfiles.phone });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return ensureProfile(phone);
  }
  return (await getProfile(phone))!;
}

export async function updateProfile(
  phone: string,
  patch: Partial<Omit<Profile, "phone" | "referralCode" | "createdAt" | "updatedAt">>,
) {
  await ensureProfile(phone);
  const [row] = await db
    .update(schema.customerProfiles)
    .set(patch)
    .where(eq(schema.customerProfiles.phone, phone))
    .returning();
  return row;
}

/**
 * Marketing purposes (offers, abandoned-booking recovery, personal suggestions) need an explicit
 * opt-in. Transactional messages (tickets, reminders, refunds, show changes) do not.
 */
export async function hasConsent(phone: string, purpose: ConsentPurpose) {
  const p = await getProfile(phone);
  return p?.consents[purpose] === true;
}
