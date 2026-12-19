"use server";
import { z } from "zod";
import { catalogChanged, runAction } from "@/lib/admin/guard";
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

export async function savePolicy(input: z.input<typeof Policy>) {
  return runAction("policy.write", async (actor) => {
    const v = Policy.parse(input);
    const next = { ...v, tiers: [...v.tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore) };
    const before = await getCancellationPolicy();
    await putSetting("cancellation_policy", next, actor.userId);
    await audit(actor, "policy.update", "setting", "cancellation_policy", before, next);
    catalogChanged();
  });
}
