import "server-only";
import { randomInt } from "node:crypto";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { blindIndex, decryptMaybe, encryptField } from "@/lib/fieldcrypt";
import { fmt } from "@/lib/i18n";
import { fmtIST } from "@/lib/time";
import type { Locale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";
import { consentHistory, currentConsent } from "./consent";
import { sendEmail, sendWhatsApp } from "./notify";
import { maskPhone, newRef, rightsDueAt, type Right } from "./rules";
import { getCareContacts } from "./settings";

/** The signed-in customer's verified mobile, or null. */
export async function customerSession() {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s?.user.phoneNumberVerified || !s.user.phoneNumber) return null;
  return { userId: s.user.id, phone: s.user.phoneNumber as string };
}

export async function createRightsRequest(
  phone: string,
  kind: Right,
  details: string,
  locale: Locale,
) {
  const now = new Date();
  const [r] = await db
    .insert(schema.rightsRequests)
    .values({
      ref: newRef("PR", now, () => randomInt(1 << 30) / (1 << 30)),
      phoneEnc: encryptField(phone),
      phoneHash: blindIndex(phone),
      kind,
      details: details.trim(),
      dueAt: rightsDueAt(now),
      createdAt: now,
    })
    .returning();
  const m = await getCareMessages(locale);
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const body = fmt(m.notify.rights, {
    ref: r.ref,
    date: fmtIST(r.dueAt, "d MMM yyyy"),
    link: `${base}/${locale}/privacy`,
  });
  await sendWhatsApp(phone, body, locale);
  await sendEmail(
    (await getCareContacts()).privacyOfficer.email,
    `Privacy request ${r.ref} (${kind})`,
    `${kind}\n${details}`,
  );
  return r;
}

export const listRightsRequests = (phone: string) =>
  db
    .select()
    .from(schema.rightsRequests)
    .where(eq(schema.rightsRequests.phoneHash, blindIndex(phone)))
    .orderBy(desc(schema.rightsRequests.createdAt));

/** Everything stored against a verified mobile, for "My data at a glance" and the downloadable copy. */
export async function myData(session: { userId: string; phone: string }, sessionId?: string) {
  const digits = session.phone.replace(/\D/g, "");
  const [user, bookings, conversations, complaints, requests, history] = await Promise.all([
    db.query.user.findFirst({ where: eq(schema.user.id, session.userId) }),
    db
      .select({
        code: schema.bookings.code,
        status: schema.bookings.status,
        totalPaise: schema.bookings.totalPaise,
        seats: schema.bookings.seatCount,
        name: schema.bookings.contactName,
        email: schema.bookings.contactEmail,
        createdAt: schema.bookings.createdAt,
        film: schema.films.title,
        cinema: schema.cinemas.name,
        startsAt: schema.shows.startsAt,
      })
      .from(schema.bookings)
      .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
      .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
      .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
      .where(
        or(
          eq(schema.bookings.contactPhone, session.phone),
          eq(schema.bookings.userId, session.userId),
        ),
      )
      .orderBy(desc(schema.bookings.createdAt))
      .limit(200),
    db
      .select({
        id: schema.conversations.id,
        channel: schema.conversations.channel,
        language: schema.conversations.language,
        createdAt: schema.conversations.createdAt,
        messages: sql<number>`(select count(*)::int from messages m where m.conversation_id = ${schema.conversations.id})`,
      })
      .from(schema.conversations)
      .where(
        or(
          eq(schema.conversations.userId, session.userId),
          and(
            eq(schema.conversations.channel, "whatsapp"),
            eq(schema.conversations.externalId, digits),
          ),
        ),
      )
      .orderBy(desc(schema.conversations.createdAt))
      .limit(100),
    db
      .select({
        ref: schema.complaints.ref,
        category: schema.complaints.category,
        status: schema.complaints.status,
        createdAt: schema.complaints.createdAt,
      })
      .from(schema.complaints)
      .where(eq(schema.complaints.phoneHash, blindIndex(session.phone)))
      .orderBy(desc(schema.complaints.createdAt)),
    listRightsRequests(session.phone),
    consentHistory([session.phone, ...(sessionId ? [`sid:${sessionId}`] : [])]),
  ]);
  return {
    account: user
      ? {
          name: user.name === "Guest" ? null : user.name,
          phone: session.phone,
          email: user.email.endsWith("@phone.interval.local") ? null : user.email,
          language: user.preferredLanguage,
          createdAt: user.createdAt,
        }
      : { name: null, phone: session.phone, email: null, language: null, createdAt: null },
    bookings,
    conversations,
    complaints,
    consent: await currentConsent(session.phone),
    consentHistory: history.map((h) => ({
      purpose: h.purpose,
      granted: h.granted,
      source: h.source,
      at: h.createdAt,
    })),
    requests: requests.map((r) => ({
      ref: r.ref,
      kind: r.kind,
      status: r.status,
      dueAt: r.dueAt,
      createdAt: r.createdAt,
    })),
  };
}
export type MyData = Awaited<ReturnType<typeof myData>>;

/** Privacy desk: every request, open ones first by due date. Mobiles are masked. */
export async function deskRightsRequests() {
  const rows = await db
    .select()
    .from(schema.rightsRequests)
    .orderBy(
      sql`${schema.rightsRequests.status} in ('done', 'rejected')`,
      schema.rightsRequests.dueAt,
    )
    .limit(300);
  const now = Date.now();
  return rows.map(({ phoneEnc, phoneHash, ...r }) => {
    void phoneHash;
    return {
      ...r,
      phone: maskPhone(decryptMaybe(phoneEnc)),
      late: r.dueAt.getTime() < now && (r.status === "open" || r.status === "in_progress"),
    };
  });
}

/** Staff update a request; closing it (done or declined) tells the customer on WhatsApp. */
export async function updateRightsRequest(
  id: string,
  staffName: string,
  next: { status: "open" | "in_progress" | "done" | "rejected"; response: string },
) {
  const closed = next.status === "done" || next.status === "rejected";
  const [r] = await db
    .update(schema.rightsRequests)
    .set({
      status: next.status,
      response: next.response.trim() || null,
      handledBy: staffName,
      closedAt: closed ? new Date() : null,
    })
    .where(eq(schema.rightsRequests.id, id))
    .returning();
  if (r && closed) {
    const m = await getCareMessages("en");
    await sendWhatsApp(
      decryptMaybe(r.phoneEnc)!,
      fmt(m.notify.rightsUpdate, {
        ref: r.ref,
        status: m.privacy.requestStatus[next.status],
        response: next.response.trim(),
      }),
      "en",
    );
  }
  return r;
}

/** Recent consent changes with masked subjects, newest first. */
export async function consentLog(limit = 200) {
  const rows = await db
    .select()
    .from(schema.consentRecords)
    .orderBy(desc(schema.consentRecords.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    who: r.subject.startsWith("sid:")
      ? `Browser ${r.subject.slice(4, 10)}`
      : maskPhone(decryptMaybe(r.subjectEnc)),
    purpose: r.purpose,
    granted: r.granted,
    source: r.source,
    minor: r.minor,
    guardian: r.guardianEnc ? maskPhone(decryptMaybe(r.guardianEnc)) : null,
    noticeVersion: r.noticeVersion,
    at: r.createdAt,
  }));
}
