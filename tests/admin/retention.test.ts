import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { pruneOldRows } from "@/lib/admin/ops";

describe("log retention", () => {
  it("drops rows past their retention and keeps recent ones", async () => {
    const tag = `retention-${Date.now()}`;
    await db.insert(schema.errorLog).values([
      { source: "test", message: tag, createdAt: new Date(Date.now() - 91 * 86400_000) },
      { source: "test", message: tag, createdAt: new Date(Date.now() - 89 * 86400_000) },
    ]);
    await db.insert(schema.analyticsEvents).values([
      { name: tag, createdAt: new Date(Date.now() - 401 * 86400_000) },
      { name: tag, createdAt: new Date() },
    ]);
    const pruned = await pruneOldRows();
    expect(pruned.error_log).toBeGreaterThanOrEqual(1);
    expect(pruned.analytics_events).toBeGreaterThanOrEqual(1);
    const left = await db.execute<{ n: number }>(
      sql`select (select count(*) from error_log where message = ${tag})::int
        + (select count(*) from analytics_events where name = ${tag})::int as n`,
    );
    expect(Number(left[0].n)).toBe(2);
  });
});
