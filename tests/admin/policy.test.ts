import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCancellationPolicy } from "@/lib/settings";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "../security/admin-session";

const state = globalThis as { staffCookie?: string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: state.staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

beforeEach(async () => {
  await resetFixtures();
  await clearStaffUsers();
});

describe("versioned cancellation policy", () => {
  it("publishes numbered versions and can make an older one live again", async () => {
    await signInAs("super_admin");
    const { savePolicy, activatePolicyVersion } =
      await import("@/app/admin/(panel)/policy/actions");
    const tiers = (pct: number) => [
      { minHoursBefore: 4, refundPercent: pct, feePerTicketPaise: 0 },
    ];
    const v1 = await savePolicy(
      { tiers: tiers(100), refundConvenienceFee: false, refundFnb: true },
      "Full refund",
    );
    const v2 = await savePolicy({ tiers: tiers(50), refundConvenienceFee: false, refundFnb: true });
    expect(v1).toMatchObject({ ok: true });
    expect(v2).toMatchObject({ ok: true });
    const active = await getCancellationPolicy();
    expect(active.tiers[0].refundPercent).toBe(50);
    expect((active as { version?: number }).version).toBe((v2 as { data: number }).data);

    await activatePolicyVersion((v1 as { data: number }).data);
    expect((await getCancellationPolicy()).tiers[0].refundPercent).toBe(100);
  });

  it("refuses roles without policy rights", async () => {
    await signInAs("manager");
    const { savePolicy } = await import("@/app/admin/(panel)/policy/actions");
    const r = await savePolicy({
      tiers: [{ minHoursBefore: 1, refundPercent: 10, feePerTicketPaise: 0 }],
      refundConvenienceFee: false,
      refundFnb: false,
    });
    expect(r.ok).toBe(false);
  });
});
