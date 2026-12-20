import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { getBaseBotSettings } from "@/lib/settings";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "../security/admin-session";

const state = globalThis as { staffCookie?: string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: state.staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  updateTag: () => {},
}));

beforeEach(async () => {
  await resetFixtures();
  await clearStaffUsers();
  await db.delete(schema.experiments);
});

const g = (en: string) => ({ en, hi: `${en} hi`, gu: `${en} gu` });

describe("A/B test actions", () => {
  it("allows one running test per kind and keeping a greeting makes it Maxi's greeting", async () => {
    await signInAs("super_admin");
    const { createExperiment, endExperiment } =
      await import("@/app/admin/(panel)/experiments/actions");
    const input = {
      kind: "greeting" as const,
      name: "Short hello",
      variants: [
        { label: "Long", greeting: g("Hello there, long one") },
        { label: "Short", greeting: g("Hi, Maxi here") },
      ],
    };
    const r = await createExperiment(input);
    expect(r.ok).toBe(true);
    expect((await createExperiment(input)).ok).toBe(false);

    const id = (r as { data: string }).data;
    expect((await endExperiment(id, "b")).ok).toBe(true);
    expect((await getBaseBotSettings()).greeting.en).toBe("Hi, Maxi here");
    const row = await db.query.experiments.findFirst();
    expect(row).toMatchObject({ status: "ended", winner: "b" });
  });

  it("refuses managers and box office staff (tests change chain-wide greetings and offers)", async () => {
    const { createExperiment } = await import("@/app/admin/(panel)/experiments/actions");
    for (const role of ["manager", "box_office"] as const) {
      await signInAs(role);
      const r = await createExperiment({ kind: "greeting", name: "x test", variants: [] });
      expect(r).toMatchObject({ ok: false, error: "Your role can't do that." });
    }
  });
});
