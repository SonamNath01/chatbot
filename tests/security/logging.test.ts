import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { errorMessage, fail } from "@/lib/http";

describe("error logging", () => {
  it("never logs the bound parameters of a failed query", async () => {
    const e = await db.execute(sql`select ${"+919876543210"}::uuid`).catch((x: unknown) => x);
    expect(String((e as Error).message)).toContain("+919876543210");
    expect(errorMessage(e)).not.toContain("9876543210");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(fail(e).status).toBe(500);
    expect(JSON.stringify(log.mock.calls)).not.toContain("9876543210");
    log.mockRestore();
  });
});
