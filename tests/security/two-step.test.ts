import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { stepAt, totp } from "@/lib/admin/totp";
import { encryptField } from "@/lib/fieldcrypt";
import { resetFixtures } from "../helpers/fixtures";
import { authCall, clearStaffUsers, cookieOf, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: (globalThis as { staffCookie?: string }).staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));

const { submitCode, turnOffTwoStep } = await import("@/app/admin/two-step/actions");
const { getStaffGate } = await import("@/lib/staff");
const SECRET = "JBSWY3DPEHPK3PXP";

describe("two-step brute force", () => {
  beforeEach(async () => {
    await resetFixtures();
    await clearStaffUsers();
  });

  it("caps guesses per day, not only per five minutes", async () => {
    const s = (await signInAs("super_admin"))!;
    await db
      .insert(schema.staffTwoStep)
      .values({ userId: s.id, secretEnc: encryptField(SECRET), enabledAt: new Date() });
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Math.ceil(Date.now() / 300_000) * 300_000;
    let accepted = 0;
    for (let window = 0; window < 12; window++) {
      vi.setSystemTime(start + window * 300_000 + 1000);
      const now = stepAt();
      const good = new Set([now - 1, now, now + 1].map((x) => totp(SECRET, x)));
      const wrong = ["000000", "111111", "222222", "333333", "444444", "555555", "666666"].filter(
        (c) => !good.has(c),
      );
      for (const code of wrong.slice(0, 6)) {
        const r = await submitCode(code);
        if (r.ok || !r.error.includes("Too many")) accepted++;
      }
    }
    vi.useRealTimers();
    expect(accepted).toBeLessThanOrEqual(20);
  });

  it("caps guesses when turning two-step off", async () => {
    const s = (await signInAs("super_admin"))!;
    await db
      .insert(schema.staffTwoStep)
      .values({ userId: s.id, secretEnc: encryptField(SECRET), enabledAt: new Date() });
    const gate = await getStaffGate(new Headers({ cookie: s.cookie }));
    await db.insert(schema.staffTwoStepSessions).values({ sessionId: gate!.sessionId });
    const now = stepAt();
    const good = new Set([now - 1, now, now + 1].map((x) => totp(SECRET, x)));
    const wrong = ["000000", "111111", "222222", "333333", "444444", "555555", "666666", "777777"]
      .filter((c) => !good.has(c))
      .slice(0, 7);
    const errors = [];
    for (const code of wrong) errors.push((await turnOffTwoStep(code)) as { error?: string });
    expect(errors.at(-1)?.error).toMatch(/Too many/);
  });

  it("accepts a code once even when two sessions send it at the same moment", async () => {
    const s = (await signInAs("super_admin"))!;
    await db
      .insert(schema.staffTwoStep)
      .values({ userId: s.id, secretEnc: encryptField(SECRET), enabledAt: new Date() });
    const second = cookieOf(
      await authCall("/sign-in/email", { email: s.email, password: "staff-password-123" }),
    );
    const code = totp(SECRET, stepAt());
    const g = globalThis as { staffCookie?: string };
    g.staffCookie = s.cookie;
    const a = submitCode(code);
    g.staffCookie = second;
    const b = submitCode(code);
    const results = await Promise.all([a, b]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});
