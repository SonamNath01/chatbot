import "server-only";
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db";
import type { ExperimentVariant } from "@/db/tables/admin";

/** Same visitor, same experiment, same variant: a hash of both, not a coin flip. */
export function assignVariant(experimentId: string, subject: string, variants: { key: string }[]) {
  const h = createHash("sha256").update(`${experimentId}:${subject}`).digest();
  return variants[h.readUInt32BE(0) % variants.length].key;
}

export interface VariantStats {
  key: string;
  exposures: number;
  conversions: number;
}

/** Conversion rates plus a two-proportion z-test of the best variant against the runner-up. */
export function compareVariants(stats: VariantStats[]) {
  const rated = stats
    .map((s) => ({ ...s, rate: s.exposures ? s.conversions / s.exposures : 0 }))
    .sort((a, b) => b.rate - a.rate);
  const [a, b] = rated;
  let z = 0;
  if (a && b && a.exposures && b.exposures) {
    const p = (a.conversions + b.conversions) / (a.exposures + b.exposures);
    const se = Math.sqrt(p * (1 - p) * (1 / a.exposures + 1 / b.exposures));
    z = se ? (a.rate - b.rate) / se : 0;
  }
  return { variants: rated, leader: a?.key ?? null, confident: z >= 1.96, z };
}

let cache: { at: number; rows: (typeof schema.experiments.$inferSelect)[] } | null = null;

export async function runningExperiments() {
  if (cache && Date.now() - cache.at < 30_000) return cache.rows;
  const rows = await db.query.experiments.findMany({
    where: eq(schema.experiments.status, "running"),
  });
  cache = { at: Date.now(), rows };
  return rows;
}

export const forgetExperiments = () => {
  cache = null;
};

/** Only browsers that already carry the session cookie count; webhooks and server jobs don't. */
async function visitorId() {
  try {
    const v = (await cookies()).get("ivl_sid")?.value;
    return v && /^[a-f0-9]{32}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** Picks this visitor's variant for the running experiment of `kind` and records the exposure. */
export async function exposeVisitor(kind: "greeting" | "offer", subject?: string | null) {
  const sid = subject ?? (await visitorId());
  if (!sid) return null;
  const x = (await runningExperiments()).find((e) => e.kind === kind);
  if (!x || x.variants.length < 2) return null;
  const key = assignVariant(x.id, sid, x.variants);
  await db
    .insert(schema.experimentExposures)
    .values({ experimentId: x.id, subject: sid, variant: key })
    .onConflictDoNothing();
  return x.variants.find((v) => v.key === key) as ExperimentVariant;
}

export async function visitorGreeting() {
  const v = await exposeVisitor("greeting").catch(() => null);
  return v?.greeting ?? null;
}

/** A visitor converts when their browsing session pays for a booking (with the variant's offer, for offer tests). */
export async function markConversions() {
  const res = await db.execute(sql`
    with c as (
      select e.experiment_id, e.subject, min(b.paid_at) as paid_at
      from experiment_exposures e
      join experiments x on x.id = e.experiment_id
      join bookings b on b.session_id = e.subject and b.paid_at >= e.created_at and b.status in ('paid', 'checked_in')
      left join offers o on o.id::text = (
        select v->>'offerId' from jsonb_array_elements(x.variants) v where v->>'key' = e.variant)
      where x.status = 'running' and e.converted_at is null and (x.kind = 'greeting' or b.offer_code = o.code)
      group by 1, 2)
    update experiment_exposures e set converted_at = c.paid_at
    from c where e.experiment_id = c.experiment_id and e.subject = c.subject`);
  return (res as unknown as { count?: number }).count ?? 0;
}

export async function experimentStats(id: string): Promise<VariantStats[]> {
  const rows = await db
    .select({
      key: schema.experimentExposures.variant,
      exposures: sql<number>`count(*)::int`,
      conversions: sql<number>`count(${schema.experimentExposures.convertedAt})::int`,
    })
    .from(schema.experimentExposures)
    .where(and(eq(schema.experimentExposures.experimentId, id)))
    .groupBy(schema.experimentExposures.variant);
  return rows;
}
