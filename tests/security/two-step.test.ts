import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { totp, stepAt } from "@/lib/admin/totp";
import { encryptField } from "@/lib/fieldcrypt";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: (globalThis as { staffCookie?: string }).staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));

const { submitCode } = await import("@/app/admin/two-step/actions");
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
      for (const code of wrong.slice(0, 6))
        if (!(await submitCode(code)).error?.includes("Too many")) accepted++;
    }
    vi.useRealTimers();
    expect(accepted).toBeLessThanOrEqual(20);
  });
});
