"use server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { forgetExperiments } from "@/lib/admin/experiments";
import { ActionError, catalogChanged, runAction } from "@/lib/admin/guard";
import { getBaseBotSettings, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const text = (max: number) => z.string().trim().min(2).max(max);
const Input = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("greeting"),
    name: text(80),
    variants: z
      .array(
        z.object({
          label: text(40),
          greeting: z.object({ en: text(280), hi: text(280), gu: text(280) }),
        }),
      )
      .min(2, "Add at least two greetings.")
      .max(4),
  }),
  z.object({
    kind: z.literal("offer"),
    name: text(80),
    variants: z
      .array(z.object({ label: text(40), offerId: z.uuid() }))
      .min(2, "Pick at least two offers.")
      .max(4),
  }),
]);

export async function createExperiment(input: z.input<typeof Input>) {
  return runAction("experiments.write", async (actor) => {
    const v = Input.parse(input);
    const clash = await db.query.experiments.findFirst({
      where: and(eq(schema.experiments.kind, v.kind), eq(schema.experiments.status, "running")),
    });
    if (clash)
      throw new ActionError(`"${clash.name}" is already testing ${v.kind}s. End it first.`);
    const variants = v.variants.map((x, i) => ({ ...x, key: String.fromCharCode(97 + i) }));
    const [row] = await db
      .insert(schema.experiments)
      .values({ name: v.name, kind: v.kind, variants, createdBy: actor.userId })
      .returning();
    await audit(actor, "experiment.create", "experiment", row.id, null, row);
    forgetExperiments();
    return row.id;
  });
}

/** Ends the test. With a winner, the greeting becomes the assistant's greeting, or losing offers are switched off. */
export async function endExperiment(id: string, winner: string | null) {
  return runAction("experiments.write", async (actor) => {
    const x = await db.query.experiments.findFirst({
      where: eq(schema.experiments.id, z.uuid().parse(id)),
    });
    if (!x || x.status !== "running") throw new ActionError("That test has already ended.");
    const win = winner ? x.variants.find((v) => v.key === winner) : null;
    if (winner && !win) throw new ActionError("Pick one of the test's variants.");
    await db
      .update(schema.experiments)
      .set({ status: "ended", winner: win?.key ?? null, endedAt: new Date() })
      .where(eq(schema.experiments.id, x.id));
    if (win?.greeting) {
      const bot = await getBaseBotSettings();
      await putSetting("bot", { ...bot, greeting: win.greeting }, actor.userId);
    }
    if (win && x.kind === "offer") {
      const losers = x.variants
        .filter((v) => v.key !== win.key && v.offerId)
        .map((v) => v.offerId!);
      if (losers.length)
        await db
          .update(schema.offers)
          .set({ active: false })
          .where(inArray(schema.offers.id, losers));
      catalogChanged();
    }
    await audit(
      actor,
      win ? "experiment.keep_winner" : "experiment.end",
      "experiment",
      x.id,
      null,
      {
        winner: win?.key ?? null,
      },
    );
    forgetExperiments();
  });
}
