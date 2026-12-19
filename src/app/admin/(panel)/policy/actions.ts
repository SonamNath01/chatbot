"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ActionError, catalogChanged, runAction } from "@/lib/admin/guard";
import { getCancellationPolicy, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const Policy = z.object({
  tiers: z
    .array(
      z.object({
        minHoursBefore: z
          .number()
          .min(0, "Hours can't be negative.")
          .max(720, "Keep it within 30 days."),
        refundPercent: z.number().int().min(0, "0–100%.").max(100, "0–100%."),
        feePerTicketPaise: z.number().int().min(0).max(100_000),
      }),
    )
    .min(1, "Keep at least one window.")
    .max(6)
    .refine(
      (t) => new Set(t.map((x) => x.minHoursBefore)).size === t.length,
      "Two windows start at the same hour.",
    ),
  refundConvenienceFee: z.boolean(),
  refundFnb: z.boolean(),
});

/** Every save is a new numbered version; the `cancellation_policy` setting always holds the active one. */
export async function savePolicy(input: z.input<typeof Policy>, note?: string) {
  return runAction("policy.write", async (actor) => {
    const v = Policy.parse(input);
    const next = { ...v, tiers: [...v.tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore) };
    const before = await getCancellationPolicy();
    const [row] = await db
      .insert(schema.policyVersions)
      .values({
        policy: next,
        note: z.string().trim().max(200).optional().parse(note) || null,
        createdBy: actor.userId,
      })
      .returning();
    const active = { ...next, version: row.version };
    await putSetting("cancellation_policy", active, actor.userId);
    await audit(actor, "policy.update", "setting", "cancellation_policy", before, active);
    catalogChanged();
    return row.version;
  });
}

export async function activatePolicyVersion(version: number) {
  return runAction("policy.write", async (actor) => {
    const row = await db.query.policyVersions.findFirst({
      where: eq(schema.policyVersions.version, z.number().int().positive().parse(version)),
    });
    if (!row) throw new ActionError("That version is gone.");
    const before = await getCancellationPolicy();
    const active = { ...row.policy, version: row.version };
    await putSetting("cancellation_policy", active, actor.userId);
    await audit(actor, "policy.activate", "setting", "cancellation_policy", before, active);
    catalogChanged();
  });
}
