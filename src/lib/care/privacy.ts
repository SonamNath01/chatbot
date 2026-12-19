import "server-only";
import { randomInt } from "node:crypto";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { blindIndex, encryptField } from "@/lib/fieldcrypt";
import { fmt } from "@/lib/i18n";
import { fmtIST } from "@/lib/time";
import type { Locale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";
import { consentHistory, currentConsent } from "./consent";
import { sendEmail, sendWhatsApp } from "./notify";
import { newRef, rightsDueAt, type Right } from "./rules";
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

export const openRightsRequests = () =>
  db
    .select()
    .from(schema.rightsRequests)
    .where(inArray(schema.rightsRequests.status, ["open", "in_progress"]))
    .orderBy(schema.rightsRequests.dueAt);
