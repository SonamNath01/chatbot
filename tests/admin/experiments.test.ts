import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import {
  assignVariant,
  compareVariants,
  experimentStats,
  exposeVisitor,
  forgetExperiments,
  markConversions,
} from "@/lib/admin/experiments";
import { resetFixtures } from "../helpers/fixtures";

describe("assignment", () => {
  const variants = [{ key: "a" }, { key: "b" }];

  it("is deterministic per visitor and roughly even", () => {
    expect(assignVariant("x1", "sid-1", variants)).toBe(assignVariant("x1", "sid-1", variants));
    const counts = { a: 0, b: 0 };
    for (let i = 0; i < 2000; i++) counts[assignVariant("x1", `sid-${i}`, variants) as "a" | "b"]++;
    expect(counts.a).toBeGreaterThan(900);
    expect(counts.b).toBeGreaterThan(900);
  });

  it("only calls a winner when the gap is significant", () => {
    const close = compareVariants([
      { key: "a", exposures: 100, conversions: 10 },
      { key: "b", exposures: 100, conversions: 11 },
    ]);
    expect(close.leader).toBe("b");
    expect(close.confident).toBe(false);
    const clear = compareVariants([
      { key: "a", exposures: 1000, conversions: 50 },
      { key: "b", exposures: 1000, conversions: 110 },
    ]);
    expect(clear).toMatchObject({ leader: "b", confident: true });
  });
});

describe("conversions", () => {
  beforeEach(async () => {
    await db.execute(sql`truncate table experiments cascade`);
    forgetExperiments();
  });

  it("records a conversion when the exposed session pays", async () => {
    const fx = await resetFixtures();
    const greeting = { en: "Hello", hi: "नमस्ते", gu: "નમસ્તે" };
    const [x] = await db
      .insert(schema.experiments)
      .values({
        name: "Greeting test",
        kind: "greeting",
        variants: [
          { key: "a", label: "A", greeting },
          { key: "b", label: "B", greeting: { ...greeting, en: "Hi there" } },
        ],
      })
      .returning();
    const sid = "f".repeat(32);
    const v = await exposeVisitor("greeting", sid);
    expect(v?.key).toBe(assignVariant(x.id, sid, x.variants));
    await db.insert(schema.bookings).values({
      code: "MXAB01",
      serial: "S-AB-01",
      showId: fx.show.id,
      sessionId: sid,
      status: "paid",
      seatCount: 2,
      breakdown: {} as never,
      totalPaise: 50000,
      paidAt: new Date(Date.now() + 1000),
    });
    expect(await markConversions()).toBe(1);
    const stats = await experimentStats(x.id);
    expect(stats).toEqual([{ key: v!.key, exposures: 1, conversions: 1 }]);
  });
});
