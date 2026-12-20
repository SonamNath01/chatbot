import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Uptime probe: 200 when the database answers, 503 when it doesn't. No details either way. */
export async function GET() {
  const up = await db.execute(sql`select 1`).then(
    () => true,
    () => false,
  );
  return Response.json(
    { ok: up, db: up ? "up" : "down" },
    { status: up ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
