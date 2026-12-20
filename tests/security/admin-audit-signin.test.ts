import { and, desc, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { authCall, clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }),
  cookies: async () => ({ get: () => undefined }),
}));

const actions = (userId: string) =>
  db
    .select({ action: schema.auditLog.action })
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.entity, "staff"), eq(schema.auditLog.entityId, userId)))
    .orderBy(desc(schema.auditLog.createdAt));

describe("staff audit trail", () => {
  it("records good and bad staff sign-ins", async () => {
    await clearStaffUsers();
    const s = await signInAs("manager");
    expect(
      (await authCall("/sign-in/email", { email: s!.email, password: "wrong-password-1" })).status,
    ).toBe(401);
    expect((await actions(s!.id)).map((r) => r.action).sort()).toEqual([
      "staff.sign_in",
      "staff.sign_in_failed",
    ]);
  });

  it("stores the caller IP on Vercel", async () => {
    const { audit } = await import("@/lib/staff");
    vi.stubEnv("VERCEL", "1");
    const id = crypto.randomUUID();
    await audit(null, "test.ip", "test", id);
    vi.unstubAllEnvs();
    const [row] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.entityId, id));
    expect(row.ip).toBe("203.0.113.9");
  });
});
