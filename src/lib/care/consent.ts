import "server-only";
import { randomInt } from "node:crypto";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalisePhone } from "@/lib/booking/checkout";
import { hmac, safeEqual } from "@/lib/booking/tickets";
import { demoMode } from "@/lib/demo";
import { sendOtpOnWhatsApp } from "@/lib/whatsapp/otp";
import { decryptField, encryptField, encryptMaybe } from "@/lib/fieldcrypt";
import { mobileSubject } from "./pii";
import { maskPhone, NOTICE_VERSION, PURPOSES, type Purpose } from "./rules";

export const sessionSubject = (sessionId: string) => `sid:${sessionId}`;
/** Where a consent subject comes from: a +91 mobile (stored hashed and encrypted) or a session subject as is. */
const toSubject = (s: string) => (s.startsWith("+") ? mobileSubject(s) : s);
export type Choices = Record<Purpose, boolean | null>;

/** Latest choice per purpose for one subject (a mobile like +919800000000, or a browser session). */
export async function currentConsent(subject: string): Promise<Choices> {
  const rows = (await db.execute(sql`
    select distinct on (purpose) purpose, granted from consent_records
    where subject = ${toSubject(subject)} order by purpose, created_at desc`)) as unknown as {
    purpose: Purpose;
    granted: boolean;
  }[];
  const out = Object.fromEntries(PURPOSES.map((p) => [p, null])) as Choices;
  for (const r of rows) if (r.purpose in out) out[r.purpose] = r.granted;
  return out;
}

/**
 * True only when the latest record for this mobile allows the purpose. Booking is a legitimate use
 * (the customer gave their details to book), so it needs no separate consent.
 */
export async function hasConsent(mobile: string, purpose: Purpose): Promise<boolean> {
  if (purpose === "booking") return true;
  const phone = normalisePhone(mobile);
  if (!phone) return false;
  const [row] = await db
    .select({ granted: schema.consentRecords.granted })
    .from(schema.consentRecords)
    .where(
      and(
        eq(schema.consentRecords.subject, mobileSubject(phone)),
        eq(schema.consentRecords.purpose, purpose),
      ),
    )
    .orderBy(desc(schema.consentRecords.createdAt))
    .limit(1);
  return row?.granted ?? false;
}

/** Append-only: logs every consent, change and withdrawal. Unchanged purposes are not re-logged. */
export async function recordConsent(
  subjects: string[],
  choices: Partial<Record<Purpose, boolean>>,
  source: string,
  extra: { minor?: boolean; guardian?: string | null } = {},
) {
  let logged = 0;
  for (const subject of subjects) {
    const now = await currentConsent(subject);
    const rows = Object.entries({ ...choices, booking: true })
      .filter(([p, v]) => (PURPOSES as readonly string[]).includes(p) && now[p as Purpose] !== v)
      .map(([purpose, granted]) => ({
        subject: toSubject(subject),
        subjectEnc: subject.startsWith("+") ? encryptField(subject) : null,
        purpose,
        granted: !!granted,
        source,
        noticeVersion: NOTICE_VERSION,
        minor: !!extra.minor,
        guardianEnc: encryptMaybe(extra.guardian),
      }));
    if (rows.length) await db.insert(schema.consentRecords).values(rows);
    logged += rows.length;
  }
  return logged;
}

export async function consentHistory(subjects: string[], limit = 100) {
  if (!subjects.length) return [];
  return db
    .select()
    .from(schema.consentRecords)
    .where(inArray(schema.consentRecords.subject, subjects.map(toSubject)))
    .orderBy(desc(schema.consentRecords.createdAt))
    .limit(limit);
}

/* ---------- Parent consent for under-18s ---------- */

const OTP_TTL_MIN = 10;
const OTP_ATTEMPTS = 5;
const PARENT_VALID_MIN = 30;
const hashCode = (id: string, code: string) => hmac(`parent-otp.${id}.${code}`);

export async function sendParentOtp(sessionId: string, rawPhone: string) {
  const phone = normalisePhone(rawPhone);
  if (!phone) return null;
  const code = String(randomInt(100000, 1000000));
  const id = crypto.randomUUID();
  await db.insert(schema.parentOtps).values({
    id,
    sessionId,
    phoneEnc: encryptField(phone),
    codeHash: hashCode(id, code),
    expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000),
  });
  const sent = await sendOtpOnWhatsApp(phone, code).catch(() => false);
  if (sent) return { id, phone: maskPhone(phone) };
  if (demoMode()) return { id, phone: maskPhone(phone), devCode: code };
  if (process.env.NODE_ENV === "production") throw new Error("OTP delivery is not configured");
  console.info(`[dev otp] parent ${maskPhone(phone)} → ${code}`);
  return { id, phone: maskPhone(phone), devCode: code };
}

export async function verifyParentOtp(sessionId: string, id: string, code: string) {
  const row = await db.query.parentOtps.findFirst({
    where: and(eq(schema.parentOtps.id, id), eq(schema.parentOtps.sessionId, sessionId)),
  });
  if (!row || row.expiresAt < new Date() || row.attempts >= OTP_ATTEMPTS) return "expired" as const;
  if (row.verifiedAt) return "ok" as const;
  if (!safeEqual(row.codeHash, hashCode(id, code))) {
    await db
      .update(schema.parentOtps)
      .set({ attempts: row.attempts + 1 })
      .where(eq(schema.parentOtps.id, id));
    return row.attempts + 1 >= OTP_ATTEMPTS ? ("expired" as const) : ("wrong" as const);
  }
  await db
    .update(schema.parentOtps)
    .set({ verifiedAt: new Date() })
    .where(eq(schema.parentOtps.id, id));
  return "ok" as const;
}

/** The parent's verified number, if this browser verified one in the last 30 minutes. */
export async function verifiedGuardian(sessionId: string, id: string) {
  const row = await db.query.parentOtps.findFirst({
    where: and(
      eq(schema.parentOtps.id, id),
      eq(schema.parentOtps.sessionId, sessionId),
      gt(schema.parentOtps.verifiedAt, new Date(Date.now() - PARENT_VALID_MIN * 60_000)),
    ),
  });
  return row ? decryptField(row.phoneEnc) : null;
}
