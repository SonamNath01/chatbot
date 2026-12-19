"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, catalogChanged, runAction } from "@/lib/admin/guard";
import { getBaseBotSettings, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM.");
const Settings = z.object({
  greeting: z.object({
    en: z.string().trim().min(5, "Write the English greeting.").max(280),
    hi: z.string().trim().min(5, "Write the Hindi greeting.").max(280),
    gu: z.string().trim().min(5, "Write the Gujarati greeting.").max(280),
  }),
  workingHours: z.object({
    open: hm,
    close: hm,
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day."),
  }),
  voiceEnabled: z.boolean(),
  handoffEnabled: z.boolean(),
  tokenBudget: z.number().int().min(5_000, "At least 5,000.").max(500_000, "At most 500,000."),
});

export async function saveBotSettings(input: z.input<typeof Settings>) {
  return runAction("bot.write", async (actor) => {
    const v = Settings.parse(input);
    const before = await getBaseBotSettings();
    await putSetting("bot", { ...v, aiEnabled: before.aiEnabled }, actor.userId);
    await audit(actor, "bot.settings", "setting", "bot", before, v);
    catalogChanged();
  });
}

/** The AI kill switch. Off keeps Maxi answering in quick-help mode: buttons, FAQs and booking steps. */
export async function setAiEnabled(on: boolean) {
  return runAction("bot.write", async (actor) => {
    const before = await getBaseBotSettings();
    const aiEnabled = z.boolean().parse(on);
    await putSetting("bot", { ...before, aiEnabled }, actor.userId);
    await audit(
      actor,
      aiEnabled ? "ai.on" : "ai.off",
      "setting",
      "bot",
      { aiEnabled: before.aiEnabled },
      { aiEnabled },
    );
  });
}

const text = (max: number) => z.string().trim().max(max);
const Faq = z.object({
  id: z.uuid().optional(),
  topic: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{2,32}$/, "One short word, like refunds or parking."),
  question: z.object({
    en: text(240).min(3, "Write the English question."),
    hi: text(240),
    gu: text(240),
  }),
  answer: z.object({
    en: text(2000).min(3, "Write the English answer."),
    hi: text(2000),
    gu: text(2000),
  }),
  keywords: z.array(z.string().trim().min(1).max(40)).max(30),
  sort: z.number().int().min(0).max(999),
  active: z.boolean(),
});

export async function saveFaq(input: z.input<typeof Faq>) {
  return runAction("bot.write", async (actor) => {
    const { id, ...v } = Faq.parse(input);
    if (id) {
      const before = await db.query.faqs.findFirst({ where: eq(schema.faqs.id, id) });
      if (!before) throw new ActionError("That answer is gone.");
      await db.update(schema.faqs).set(v).where(eq(schema.faqs.id, id));
      await audit(actor, "faq.update", "faq", id, before, v);
    } else {
      const [row] = await db.insert(schema.faqs).values(v).returning({ id: schema.faqs.id });
      await audit(actor, "faq.create", "faq", row.id, null, v);
    }
    catalogChanged();
  });
}

export async function setFaqActive(id: string, active: boolean) {
  return runAction("bot.write", async (actor) => {
    await db
      .update(schema.faqs)
      .set({ active: z.boolean().parse(active) })
      .where(eq(schema.faqs.id, z.uuid().parse(id)));
    await audit(actor, active ? "faq.enable" : "faq.disable", "faq", id, null, { active });
    catalogChanged();
  });
}

export async function deleteFaq(id: string) {
  return runAction("bot.write", async (actor) => {
    const [before] = await db
      .delete(schema.faqs)
      .where(eq(schema.faqs.id, z.uuid().parse(id)))
      .returning();
    if (!before) throw new ActionError("That answer is already gone.");
    await audit(actor, "faq.delete", "faq", id, before, null);
    catalogChanged();
  });
}

export async function reorderFaqs(ids: string[]) {
  return runAction("bot.write", async (actor) => {
    const order = z.array(z.uuid()).max(500).parse(ids);
    await db.transaction(async (tx) => {
      for (const [i, id] of order.entries())
        await tx.update(schema.faqs).set({ sort: i }).where(eq(schema.faqs.id, id));
    });
    await audit(actor, "faq.reorder", "faq", null, null, { order });
    catalogChanged();
  });
}
