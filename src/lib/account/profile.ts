import "server-only";
import { randomInt } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { isUniqueViolation } from "@/lib/booking/holds";
import { currentConsent, recordConsent } from "@/lib/care/consent";
import type { Purpose } from "@/lib/care/rules";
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
    .set({
      ...rest,
      ...(email !== undefined ? { emailEnc: encryptMaybe(email) } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.customerProfiles.phoneKey, pkey(phone)))
    .returning();
  return toProfile(row);
}

/**
 * My Max switches map onto care's consent records: "offers" (also unfinished-booking nudges) is
 * marketing, "personal" is personalisation. Transactional messages need no opt-in.
 */
const PURPOSE = { offers: "marketing", personal: "personalisation" } as const;
export type Consents = Record<keyof typeof PURPOSE, boolean>;

export async function getConsents(phone: string): Promise<Consents> {
  const c = await currentConsent(phone);
  return { offers: c.marketing === true, personal: c.personalisation === true };
}

export const setConsents = (phone: string, c: Partial<Consents>) =>
  recordConsent(
    [phone],
    Object.fromEntries(Object.entries(c).map(([k, v]) => [PURPOSE[k as keyof Consents], v])),
    "my_max",
  );

/** SQL condition on customer_profiles: the latest consent record for this number grants the purpose. */
export const consented = (purpose: Purpose) =>
  sql`(select c.granted from consent_records c where c.subject = 'm:' || ${schema.customerProfiles.phoneKey} and c.purpose = ${purpose} order by c.created_at desc limit 1) is true`;
