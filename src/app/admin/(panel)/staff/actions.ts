"use server";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, runAction } from "@/lib/admin/guard";
import { getAgentLanguages, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const ROLES = ["super_admin", "manager", "box_office", "analyst"] as const;
const Base = z.object({
  name: z.string().trim().min(2, "Add their name.").max(80),
  role: z.enum(ROLES),
  cinemaId: z.uuid().nullable(),
});
const scoped = <T extends z.infer<typeof Base>>(v: T) =>
  !((v.role === "manager" || v.role === "box_office") && !v.cinemaId);
const scopeMsg = { message: "Managers and box office need a cinema.", path: ["cinemaId"] };

const Create = Base.extend({
  email: z.email("That email doesn't look right.").transform((e) => e.toLowerCase()),
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .max(128, "Use at most 128 characters."),
}).refine(scoped, scopeMsg);

const Update = Base.extend({
  userId: z.string().min(1),
  active: z.boolean(),
  languages: z
    .array(z.enum(["en", "hi", "gu"]))
    .max(3)
    .optional(),
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .max(128, "Use at most 128 characters.")
    .or(z.literal("")),
}).refine(scoped, scopeMsg);

export async function createStaff(input: z.input<typeof Create>) {
  return runAction("staff.write", async (actor) => {
    const v = Create.parse(input);
    const taken = await db.query.user.findFirst({ where: eq(schema.user.email, v.email) });
    if (taken)
      throw new ActionError("Someone already uses that email.", { email: "Already in use." });
    const id = crypto.randomUUID();
    const password = await hashPassword(v.password);
    await db.transaction(async (tx) => {
      await tx
        .insert(schema.user)
        .values({ id, name: v.name, email: v.email, emailVerified: true, role: "staff" });
      await tx.insert(schema.account).values({
        id: crypto.randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password,
      });
      await tx.insert(schema.staff).values({
        userId: id,
        role: v.role,
        displayName: v.name,
        cinemaId: v.role === "super_admin" || v.role === "analyst" ? null : v.cinemaId,
      });
    });
    await audit(actor, "staff.create", "staff", id, null, {
      name: v.name,
      email: v.email,
      role: v.role,
      cinemaId: v.cinemaId,
    });
  });
}

export async function updateStaff(input: z.input<typeof Update>) {
  return runAction("staff.write", async (actor) => {
    const v = Update.parse(input);
    const before = await db.query.staff.findFirst({ where: eq(schema.staff.userId, v.userId) });
    if (!before) throw new ActionError("That staff member is gone.");
    if (v.userId === actor.userId && (v.role !== before.role || !v.active))
      throw new ActionError("You can't change your own role or lock yourself out.");
    const after = {
      displayName: v.name,
      role: v.role,
      cinemaId: v.role === "super_admin" || v.role === "analyst" ? null : v.cinemaId,
      active: v.active,
    };
    await db.transaction(async (tx) => {
      await tx.update(schema.staff).set(after).where(eq(schema.staff.userId, v.userId));
      await tx.update(schema.user).set({ name: v.name }).where(eq(schema.user.id, v.userId));
      if (v.password)
        await tx
          .update(schema.account)
          .set({ password: await hashPassword(v.password) })
          .where(eq(schema.account.userId, v.userId));
      if (!v.active || v.password)
        await tx.delete(schema.session).where(eq(schema.session.userId, v.userId));
    });
    if (v.languages) {
      const langs = await getAgentLanguages();
      await putSetting("agent_languages", { ...langs, [v.userId]: v.languages }, actor.userId);
    }
    await audit(
      actor,
      "staff.update",
      "staff",
      v.userId,
      {
        displayName: before.displayName,
        role: before.role,
        cinemaId: before.cinemaId,
        active: before.active,
      },
      {
        ...after,
        languages: v.languages,
        passwordReset: !!v.password,
      },
    );
  });
}

export async function resetTwoStep(userId: string) {
  return runAction("staff.write", async (actor) => {
    const id = z.string().min(1).parse(userId);
    await db.transaction(async (tx) => {
      await tx.delete(schema.staffTwoStep).where(eq(schema.staffTwoStep.userId, id));
      await tx.delete(schema.session).where(eq(schema.session.userId, id));
    });
    await audit(actor, "two_step.reset", "staff", id);
  });
}
