import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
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
  await db.delete(schema.brainDrafts);
});

describe("FAQ draft review", () => {
  it("two approvals at once create one FAQ, and a failed approval leaves the draft pending", async () => {
    await signInAs("super_admin");
    const { approveFaqDraft, approveTranslation } =
      await import("@/app/admin/(panel)/faq-learning/actions");
    const [draft] = await db
      .insert(schema.brainDrafts)
      .values({ kind: "faq", key: "k1", source: "rules", payload: { topic: "parking" } })
      .returning();
    const input = { id: draft.id, question: "Is there parking?", answer: "Yes, free for 3 hours." };
    const results = await Promise.all([approveFaqDraft(input), approveFaqDraft(input)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.select().from(schema.faqs)).toHaveLength(1);

    const [t] = await db
      .insert(schema.brainDrafts)
      .values({
        kind: "translation",
        key: "k2",
        source: "rules",
        payload: { entity: "faq", id: draft.id, field: "question", lang: "hi" },
      })
      .returning();
    expect((await approveTranslation({ id: t.id, text: "x" })).ok).toBe(false);
    const after = await db.query.brainDrafts.findFirst({ where: eq(schema.brainDrafts.id, t.id) });
    expect(after?.status).toBe("pending");
  });
});
