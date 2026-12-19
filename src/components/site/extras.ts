import "server-only";
import { and, avg, count, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db, schema } from "@/db";
import { getShowtimes, listCinemas } from "@/lib/catalog";
import { FESTIVALS, filmTags, health, type Health, type ShowLoad } from "@/lib/catalog/site-rules";
import { istDateKey } from "@/lib/time";

type L10n = { en: string; hi: string; gu: string };

async function readSetting<T extends object>(key: string, fallback: T): Promise<T> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, key) });
  return row ? { ...fallback, ...(row.value as Partial<T>) } : fallback;
}

export async function filmFlags() {
  "use cache";
  cacheLife("hours");
  cacheTag("films");
  const rows = await db.select().from(schema.filmFlags);
  return Object.fromEntries(rows.map((r) => [r.filmId, r]));
}

/** Today's tags from live bookings and holds. Call inside a dynamic boundary. */
export async function liveTags() {
  const [shows, cins] = await Promise.all([
    getShowtimes({ date: istDateKey(), includePast: true }),
    listCinemas(),
  ]);
  const city = new Map(cins.map((c) => [c.id, c.city.slug]));
  const loads: ShowLoad[] = shows.map((s) => ({
    filmId: s.filmId,
    city: city.get(s.cinemaId) ?? "",
    occupancy: s.startsAt.getTime() > Date.now() ? s.occupancy : 0,
    tickets: s.taken,
  }));
  return filmTags(loads);
}

export async function reviewSummary(filmId: string) {
  const visible = and(eq(schema.filmReviews.filmId, filmId), eq(schema.filmReviews.hidden, false));
  const [[agg], list] = await Promise.all([
    db
      .select({ avg: avg(schema.filmReviews.rating), n: count() })
      .from(schema.filmReviews)
      .where(visible),
    db
      .select()
      .from(schema.filmReviews)
      .where(visible)
      .orderBy(desc(schema.filmReviews.createdAt))
      .limit(6),
  ]);
  return { avg: agg.avg ? Number(agg.avg) : null, count: agg.n, list };
}

export interface Officer {
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
}
export const OFFICER_PLACEHOLDER: Officer = {
  name: "",
  designation: "Grievance Officer",
  email: "grievance@maxcinema.in",
  phone: "",
  address: "Max Cinema, Sindhu Bhavan Marg, Bodakdev, Ahmedabad 380054",
};

export interface Official {
  whatsapp: string;
  verified: boolean;
  domain: string;
}
const OFFICIAL: Official = {
  whatsapp: "+91 79 4000 1200",
  verified: false,
  domain: "maxcinema.in",
};

export interface Incident {
  active: boolean;
  level: "degraded" | "down";
  parts: ("booking" | "payments" | "maxi")[];
  message: L10n;
  since: string | null;
}
export const NO_INCIDENT: Incident = {
  active: false,
  level: "degraded",
  parts: [],
  message: { en: "", hi: "", gu: "" },
  since: null,
};

export async function trustSettings() {
  "use cache";
  cacheLife("minutes");
  cacheTag("settings");
  const [officer, official] = await Promise.all([
    readSetting<Officer>("grievance.officer", OFFICER_PLACEHOLDER),
    readSetting<Official>("site.official", OFFICIAL),
  ]);
  return { officer, official };
}

export const getIncident = () => readSetting<Incident>("site.incident", NO_INCIDENT);

export interface ServiceStatus {
  parts: Record<"booking" | "payments" | "maxi", Health>;
  incident: Incident;
  checkedAt: string;
}

/** Booking, payment and Maxi health from the last hour of failures, with the manual incident on top. */
export async function serviceStatus(): Promise<ServiceStatus> {
  const since = sql`now() - interval '60 minutes'`;
  const rate = (
    table: typeof schema.bookings | typeof schema.payments,
    failed: ReturnType<typeof sql>,
  ) =>
    db
      .select({ total: count(), failed: sql<number>`count(*) filter (where ${failed})::int` })
      .from(table)
      .where(gt(table.createdAt, since));
  const [[b], [p], [m], incident] = await Promise.all([
    rate(schema.bookings, sql`${schema.bookings.status} = 'failed'`),
    rate(schema.payments, sql`${schema.payments.status} = 'failed'`),
    db
      .select({
        total: count(),
        failed: sql<number>`count(*) filter (where ${schema.messages.failed})::int`,
      })
      .from(schema.messages)
      .where(and(eq(schema.messages.role, "assistant"), gt(schema.messages.createdAt, since))),
    getIncident(),
  ]);
  const parts = { booking: health(b), payments: health(p), maxi: health(m) };
  if (incident.active)
    for (const k of incident.parts.length
      ? incident.parts
      : (["booking", "payments", "maxi"] as const))
      parts[k] = parts[k] === "down" ? "down" : incident.level;
  return { parts, incident, checkedAt: new Date().toISOString() };
}

export async function festivalOffers() {
  "use cache";
  cacheLife("hours");
  cacheTag("offers");
  const codes = FESTIVALS.map((f) => f.offer);
  return db.select().from(schema.offers).where(inArray(schema.offers.code, codes));
}
