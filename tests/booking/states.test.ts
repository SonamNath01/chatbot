import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { BOOKING, canMove, COMPLAINT, fromStates, move, SHOW } from "@/lib/states";
import { resetFixtures } from "../helpers/fixtures";

describe("state machines", () => {
  it("knows the legal moves", () => {
    expect(canMove(BOOKING, "pending", "paid")).toBe(true);
    expect(canMove(BOOKING, "refunded", "paid")).toBe(false);
    expect(canMove(SHOW, "cancelled", "scheduled")).toBe(false);
    expect(fromStates(BOOKING, "paid").sort()).toEqual(["expired", "pending"]);
    expect(fromStates(COMPLAINT, "resolved").sort()).toEqual(["acknowledged", "open", "reopened"]);
  });

  it("moves a row once and refuses an illegal move", async () => {
    const { show } = await resetFixtures();
    const where = eq(schema.shows.id, show.id);
    expect(await move(db, schema.shows, SHOW, where, "cancelled")).toHaveLength(1);
    expect(await move(db, schema.shows, SHOW, where, "cancelled")).toHaveLength(0);
    expect(await move(db, schema.shows, SHOW, where, "scheduled")).toHaveLength(0);
    const [s] = await db.select().from(schema.shows).where(and(where));
    expect(s.status).toBe("cancelled");
  });

  it("the database refuses an unknown status", async () => {
    await resetFixtures();
    await expect(
      db
        .insert(schema.strayCaptures)
        .values({
          providerPaymentId: "p",
          providerOrderId: "o",
          source: "booking",
          amountPaise: 1,
          status: "lost" as never,
        }),
    ).rejects.toThrow();
  });
});
