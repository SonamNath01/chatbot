import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { encryptField } from "@/lib/fieldcrypt";
import { resetFixtures } from "../helpers/fixtures";
import { authCall, clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: (globalThis as { staffCookie?: string }).staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));

describe("staff session with two-step still owed", () => {
  beforeEach(async () => {
    await resetFixtures();
    await clearStaffUsers();
  });

  it("can't revoke sessions or edit the account through Better Auth", async () => {
    const s = (await signInAs("super_admin"))!;
    await db
      .insert(schema.staffTwoStep)
      .values({ userId: s.id, secretEnc: encryptField("JBSWY3DPEHPK3PXP"), enabledAt: new Date() });
    const other = (
      await authCall("/sign-in/email", { email: s.email, password: "staff-password-123" })
    ).headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    for (const [path, body] of [
      ["/revoke-sessions", {}],
      ["/revoke-other-sessions", {}],
      ["/update-user", { name: "Mallory" }],
      [
        "/change-password",
        { currentPassword: "staff-password-123", newPassword: "another-pass-123" },
      ],
    ] as const)
      expect((await authCall(path, body, other)).status, path).toBe(403);
    const user = await db.query.user.findFirst({ where: eq(schema.user.id, s.id) });
    expect(user?.name).not.toBe("Mallory");
    const sessions = await db.select().from(schema.session).where(eq(schema.session.userId, s.id));
    expect(sessions.length).toBe(2);
  });
});
