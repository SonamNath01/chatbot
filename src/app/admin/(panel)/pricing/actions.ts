"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema, type Tx } from "@/db";
import { ActionError, catalogChanged, runAction } from "@/lib/admin/guard";
import { audit } from "@/lib/staff";

const Rule = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(2, "Name the rule.").max(80),
    cinemaId: z.uuid().nullable(),
    category: z.enum(["classic", "prime", "recliner"]).nullable(),
    format: z.enum(["2d", "3d", "vistara", "rumble", "laser"]).nullable(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).nullable(),
    startMinute: z.number().int().min(0).max(1439).nullable(),
    endMinute: z.number().int().min(1).max(1440).nullable(),
    mode: z.enum(["set", "add", "percent"]),
    amountPaise: z.number().int().min(-1_000_000).max(1_000_000),
    priority: z.number().int().min(0).max(99),
    active: z.boolean(),
  })
  .refine((r) => r.startMinute == null || r.endMinute == null || r.startMinute < r.endMinute, {
    message: "The window must end after it starts.",
    path: ["endMinute"],
  })
  .refine((r) => r.mode !== "set" || r.amountPaise > 0, {
    message: "A base price must be above ₹0.",
    path: ["amountPaise"],
  })
  .refine((r) => r.mode !== "percent" || (r.amountPaise >= -9000 && r.amountPaise <= 20000), {
    message: "Keep it between −90% and +200%.",
    path: ["amountPaise"],
  });

/** Every seat category must keep an unconditional base price, or checkout can't price a seat. */
async function assertBasePrices(tx: Tx) {
  const rules = await tx.select().from(schema.priceRules);
  const missing = (["classic", "prime", "recliner"] as const).filter(
    (c) =>
      !rules.some(
        (r) =>
          r.active &&
          r.mode === "set" &&
          (r.category === c || r.category == null) &&
          !r.cinemaId &&
          !r.format &&
          !r.daysOfWeek?.length &&
          r.startMinute == null &&
          r.endMinute == null,
      ),
  );
  if (missing.length)
    throw new ActionError(
      `That would leave ${missing.join(", ")} seats without a base price. Add another base first.`,
    );
}

export async function savePriceRule(input: z.input<typeof Rule>) {
  return runAction("pricing.write", async (actor) => {
    const { id, ...v } = Rule.parse(input);
    const values = { ...v, daysOfWeek: v.daysOfWeek?.length ? v.daysOfWeek : null };
    if (id) {
      const before = await db.query.priceRules.findFirst({ where: eq(schema.priceRules.id, id) });
      if (!before) throw new ActionError("That rule is gone.");
      await db.transaction(async (tx) => {
        await tx.update(schema.priceRules).set(values).where(eq(schema.priceRules.id, id));
        await assertBasePrices(tx);
      });
      await audit(actor, "price_rule.update", "price_rule", id, before, values);
    } else {
      const [row] = await db
        .insert(schema.priceRules)
        .values(values)
        .returning({ id: schema.priceRules.id });
      await audit(actor, "price_rule.create", "price_rule", row.id, null, values);
    }
    catalogChanged();
  });
}

export async function setPriceRuleActive(id: string, active: boolean) {
  return runAction("pricing.write", async (actor) => {
    z.uuid().parse(id);
    await db.transaction(async (tx) => {
      await tx
        .update(schema.priceRules)
        .set({ active: z.boolean().parse(active) })
        .where(eq(schema.priceRules.id, id));
      await assertBasePrices(tx);
    });
    await audit(
      actor,
      active ? "price_rule.enable" : "price_rule.disable",
      "price_rule",
      id,
      null,
      { active },
    );
    catalogChanged();
  });
}

export async function deletePriceRule(id: string) {
  return runAction("pricing.write", async (actor) => {
    z.uuid().parse(id);
    const before = await db.transaction(async (tx) => {
      const [row] = await tx
        .delete(schema.priceRules)
        .where(eq(schema.priceRules.id, id))
        .returning();
      if (!row) throw new ActionError("That rule is already gone.");
      await assertBasePrices(tx);
      return row;
    });
    await audit(actor, "price_rule.delete", "price_rule", id, before, null);
    catalogChanged();
  });
}
