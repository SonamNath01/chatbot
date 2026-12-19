import "server-only";
import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ConsentPurpose } from "@/db/tables/account";
import { isUniqueViolation } from "@/lib/booking/holds";
import {
  blindIndex,
  decryptField,
  decryptMaybe,
  encryptField,
  encryptMaybe,
} from "@/lib/fieldcrypt";

type Row = typeof schema.customerProfiles.$inferSelect;
export type Profile = Omit<Row, "phoneEnc" | "emailEnc"> & { phone: string; email: string | null };

/** Every phone in the account tables is stored as this keyed hash, plus an encrypted copy where we must send to it. */
export const pkey = (phone: string) => blindIndex(phone);

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const randomCode = (n: number) =>
  Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export const toProfile = ({ phoneEnc, emailEnc, ...rest }: Row): Profile => ({
  ...rest,
  phone: decryptField(phoneEnc),
  email: decryptMaybe(emailEnc),
});

export async function getProfile(phone: string) {
  const row = await db.query.customerProfiles.findFirst({
    where: eq(schema.customerProfiles.phoneKey, pkey(phone)),
  });
  return row ? toProfile(row) : null;
}

/** Creates the profile the first time a number signs in. Every number is a Max Club member. */
export async function ensureProfile(phone: string): Promise<Profile> {
  const existing = await getProfile(phone);
  if (existing) return existing;
  try {
    await db
      .insert(schema.customerProfiles)
      .values({
        phoneKey: pkey(phone),
        phoneEnc: encryptField(phone),
        referralCode: `MAX${randomCode(5)}`,
      })
      .onConflictDoNothing({ target: schema.customerProfiles.phoneKey });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return ensureProfile(phone);
  }
  return (await getProfile(phone))!;
}

export async function updateProfile(
  phone: string,
  patch: Partial<Omit<Profile, "phone" | "phoneKey" | "referralCode" | "createdAt" | "updatedAt">>,
) {
  await ensureProfile(phone);
  const { email, ...rest } = patch;
  const [row] = await db
    .update(schema.customerProfiles)
    .set({ ...rest, ...(email !== undefined ? { emailEnc: encryptMaybe(email) } : {}) })
    .where(eq(schema.customerProfiles.phoneKey, pkey(phone)))
    .returning();
  return toProfile(row);
}

/**
 * Marketing purposes (offers, abandoned-booking recovery, personal suggestions) need an explicit
 * opt-in. Transactional messages (tickets, reminders, refunds, show changes) do not.
 */
export async function hasConsent(phone: string, purpose: ConsentPurpose) {
  const p = await getProfile(phone);
  return p?.consents[purpose] === true;
}
