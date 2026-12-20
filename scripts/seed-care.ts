import "dotenv/config";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { blindIndex, encryptField } from "../src/lib/fieldcrypt";
import {
  NOTICE_VERSION,
  rightsDueAt,
  routeFor,
  slaFor,
  type Category,
} from "../src/lib/care/rules";
import { DEFAULT_CONTACTS, DEFAULT_OFFICER } from "../src/lib/care/settings";

/* Run by scripts/seed.ts with the react-server condition, so the server-only field encryption loads. */
const url = process.argv.includes("--test")
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;
const client = postgres(url!, { max: 2, onnotice: () => {} });
const db = drizzle(client, { schema });
const H = 3600_000;

async function main() {
  await db.execute(
    sql`truncate table complaint_events, complaints, consent_records, rights_requests, parent_otps restart identity cascade`,
  );
  for (const [key, value] of [
    ["grievance.officer", { ...DEFAULT_OFFICER }],
    ["care.contacts", { ...DEFAULT_CONTACTS }],
  ] as [string, Record<string, unknown>][])
    await db
      .insert(schema.settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value } });

  const cinemas = await db.select({ id: schema.cinemas.id }).from(schema.cinemas).limit(2);
  const [booking] = await db
    .select({ id: schema.bookings.id, cinemaId: schema.shows.cinemaId })
    .from(schema.bookings)
    .innerJoin(schema.shows, sql`${schema.shows.id} = ${schema.bookings.showId}`)
    .where(sql`${schema.bookings.status} = 'paid'`)
    .limit(1);
  const now = Date.now();
  const seal = (phone: string) => ({ phoneEnc: encryptField(phone), phoneHash: blindIndex(phone) });
  const rows: {
    ref: string;
    category: Category;
    ageH: number;
    description: string;
    language?: string;
    translation?: string;
    phone: string;
    name: string;
    state: "open" | "acknowledged" | "resolved";
    booking?: boolean;
  }[] = [
    {
      ref: "MC-2612-K7QD4M",
      category: "refund",
      ageH: 30,
      description: "I cancelled my show but the refund hasn't reached my card yet.",
      phone: "+919825012345",
      name: "Riya Shah",
      state: "acknowledged",
      booking: true,
    },
    {
      ref: "MC-2612-P3XH8T",
      category: "cleanliness",
      ageH: 3,
      description: "સીટ નીચે પોપકોર્ન અને ખાલી બોટલો પડી હતી, સ્ક્રીન 2.",
      language: "gu",
      translation: "There was popcorn and empty bottles under the seat, screen 2.",
      phone: "+919898011223",
      name: "Harsh Patel",
      state: "open",
    },
    {
      ref: "MC-2612-W9RB2N",
      category: "sound_picture",
      ageH: 80,
      description: "The sound kept cutting out for ten minutes in the second half.",
      phone: "+919712044556",
      name: "Anil Mehta",
      state: "resolved",
    },
    {
      ref: "MC-2612-T5MV6Z",
      category: "food",
      ageH: 0.5,
      description: "नाचोज़ ठंडे थे और चीज़ सॉस ख़त्म हो गया था।",
      language: "hi",
      translation: "The nachos were cold and the cheese sauce had run out.",
      phone: "+919426077889",
      name: "Pooja Desai",
      state: "open",
    },
  ];
  for (const [i, r] of rows.entries()) {
    const createdAt = new Date(now - r.ageH * H);
    const sla = slaFor(r.category, createdAt);
    const ackAt = r.state === "open" ? null : new Date(createdAt.getTime() + 0.6 * H);
    const [c] = await db
      .insert(schema.complaints)
      .values({
        ref: r.ref,
        category: r.category,
        description: r.description,
        language: r.language ?? "en",
        translation: r.translation ?? null,
        status: r.state,
        channel: i % 2 ? "chat" : "web",
        team: routeFor(r.category),
        level: r.state === "open" && r.ageH > 1 ? 1 : 0,
        cinemaId: (r.booking ? booking?.cinemaId : cinemas[i % cinemas.length]?.id) ?? null,
        bookingId: r.booking ? (booking?.id ?? null) : null,
        name: r.name,
        ...seal(r.phone),
        ...sla,
        acknowledgedAt: ackAt,
        resolvedAt: r.state === "resolved" ? new Date(createdAt.getTime() + 20 * H) : null,
        resolution:
          r.state === "resolved"
            ? {
                kind: "coupon",
                note: "Sorry about the sound.",
                amountPaise: 20000,
                couponCode: "SORRYW9RB2N",
                proposedBy: "Nisha",
                proposedAt: createdAt.toISOString(),
                approvedBy: "Nisha",
                approvedAt: createdAt.toISOString(),
              }
            : null,
        createdAt,
      })
      .returning();
    await db
      .insert(schema.complaintEvents)
      .values([
        { complaintId: c.id, kind: "created", actor: "customer", customer: true, createdAt },
        ...(ackAt
          ? [
              {
                complaintId: c.id,
                kind: "acknowledged",
                actor: "Nisha",
                customer: true,
                createdAt: ackAt,
              },
            ]
          : []),
        ...(r.state === "resolved"
          ? [
              {
                complaintId: c.id,
                kind: "resolved",
                actor: "Nisha",
                customer: true,
                body: "Here's a coupon for ₹200 off your next visit: SORRYW9RB2N.",
                createdAt: c.resolvedAt!,
              },
            ]
          : []),
      ]);
  }

  const reqAt = new Date(now - 4 * 24 * H);
  await db
    .insert(schema.rightsRequests)
    .values({
      ref: "PR-2612-A4KD7Q",
      kind: "access",
      details: "Please send me a copy of my data.",
      dueAt: rightsDueAt(reqAt),
      createdAt: reqAt,
      ...seal("+919825012345"),
    });
  const subject = `m:${blindIndex("+919825012345")}`;
  await db
    .insert(schema.consentRecords)
    .values(
      (["booking", "whatsapp", "marketing"] as const).map((purpose) => ({
        subject,
        subjectEnc: encryptField("+919825012345"),
        purpose,
        granted: purpose !== "marketing",
        source: "popup",
        noticeVersion: NOTICE_VERSION,
        createdAt: reqAt,
      })),
    );
  console.log(`  ${rows.length} complaints, 1 privacy request, grievance officer`);
  await client.end();
}

main().catch(async (e) => {
  console.error(e);
  await client.end();
  process.exit(1);
});
