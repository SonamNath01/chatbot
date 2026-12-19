"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, catalogChanged, runAction } from "@/lib/admin/guard";
import { putSetting } from "@/lib/settings";
import { audit, type StaffContext } from "@/lib/staff";
import { fromIST } from "@/lib/time";

const CATS = ["classic", "prime", "recliner", "wheelchair", "companion"] as const;
const L10n = (what: string) =>
  z.object({
    en: z.string().trim().min(2, `Add the English ${what}.`).max(240),
    hi: z.string().trim().max(240),
    gu: z.string().trim().max(240),
  });
const paise = z.number().int().min(0).max(10_000_000);
const appliesTo = z.enum(["tickets", "fnb", "total"]);

const Benefit = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("percent"),
    percent: z.number().min(1, "At least 1%.").max(100, "At most 100%."),
    maxPaise: paise.optional(),
    appliesTo,
  }),
  z.object({ type: z.literal("flat"), amountPaise: paise.min(100, "At least ₹1."), appliesTo }),
  z.object({ type: z.literal("bogo"), category: z.enum(CATS).optional() }),
  z.object({ type: z.literal("seat_price"), pricePaise: paise, category: z.enum(CATS).optional() }),
  z.object({
    type: z.literal("fnb_combo"),
    itemSlug: z.string().min(1, "Pick the combo."),
    pricePaise: paise,
  }),
]);

const Eligibility = z.object({
  minTickets: z.number().int().min(1).max(10).optional(),
  maxTickets: z.number().int().min(1).max(10).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  startMinute: z.number().int().min(0).max(1439).optional(),
  endMinute: z.number().int().min(1).max(1440).optional(),
  categories: z.array(z.enum(CATS)).optional(),
  formats: z.array(z.enum(["2d", "3d", "vistara", "rumble", "laser"])).optional(),
  cinemaIds: z.array(z.uuid()).optional(),
  cardBins: z.array(z.string().regex(/^\d{4,8}$/, "Card BINs are 4–8 digits.")).optional(),
  requiresId: z.enum(["student", "senior"]).optional(),
  minSubtotalPaise: paise.optional(),
  channels: z.array(z.enum(["web", "whatsapp", "box_office", "admin"])).optional(),
  newCustomersOnly: z.boolean().optional(),
});

const dt = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time.");
const Offer = z
  .object({
    id: z.uuid().optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,20}$/, "3–20 letters or digits, no spaces."),
    kind: z.enum(["bank", "weekday", "student", "senior", "combo", "promo"]),
    title: L10n("title"),
    description: L10n("description"),
    benefit: Benefit,
    eligibility: Eligibility,
    validFrom: dt,
    validTo: dt,
    usageLimit: z.number().int().min(1).nullable(),
    perUserLimit: z.number().int().min(1).nullable(),
    autoApply: z.boolean(),
    active: z.boolean(),
  })
  .refine((o) => o.validFrom < o.validTo, {
    message: "It has to end after it starts.",
    path: ["validTo"],
  })
  .refine(
    (o) =>
      !o.eligibility.minTickets ||
      !o.eligibility.maxTickets ||
      o.eligibility.minTickets <= o.eligibility.maxTickets,
    { message: "Minimum is above maximum.", path: ["eligibility.maxTickets"] },
  )
  .refine(
    (o) =>
      o.eligibility.startMinute == null ||
      o.eligibility.endMinute == null ||
      o.eligibility.startMinute < o.eligibility.endMinute,
    { message: "The window must end after it starts.", path: ["eligibility.endMinute"] },
  );

const isGlobalRole = (s: StaffContext) => s.role === "super_admin";
const ownsOffer = (s: StaffContext, cinemaIds?: string[]) =>
  isGlobalRole(s) || (!!s.cinemaId && cinemaIds?.length === 1 && cinemaIds[0] === s.cinemaId);

export async function saveOffer(input: z.input<typeof Offer>) {
  return runAction("offers.write", async (actor) => {
    const { id, validFrom, validTo, ...v } = Offer.parse(input);
    const clean = Object.fromEntries(
      Object.entries(v.eligibility).filter(
        ([, x]) => x !== undefined && x !== false && !(Array.isArray(x) && !x.length),
      ),
    );
    const eligibility = isGlobalRole(actor)
      ? clean
      : { ...clean, cinemaIds: actor.cinemaId ? [actor.cinemaId] : [] };
    if (!ownsOffer(actor, eligibility.cinemaIds as string[] | undefined))
      throw new ActionError("Managers can only run offers at their own cinema.");
    const values = {
      ...v,
      eligibility,
      validFrom: fromIST(validFrom.slice(0, 10), validFrom.slice(11)),
      validTo: fromIST(validTo.slice(0, 10), validTo.slice(11)),
    };
    if (id) {
      const before = await db.query.offers.findFirst({ where: eq(schema.offers.id, id) });
      if (!before) throw new ActionError("That offer is gone.");
      if (!ownsOffer(actor, before.eligibility.cinemaIds))
        throw new ActionError("That offer runs at other cinemas too. Ask a super admin.");
      await db.update(schema.offers).set(values).where(eq(schema.offers.id, id));
      await audit(actor, "offer.update", "offer", id, before, values);
    } else {
      const [row] = await db
        .insert(schema.offers)
        .values(values)
        .returning({ id: schema.offers.id });
      await audit(actor, "offer.create", "offer", row.id, null, values);
    }
    catalogChanged();
  });
}

export async function setOfferActive(id: string, active: boolean) {
  return runAction("offers.write", async (actor) => {
    const before = await db.query.offers.findFirst({
      where: eq(schema.offers.id, z.uuid().parse(id)),
    });
    if (!before) throw new ActionError("That offer is gone.");
    if (!ownsOffer(actor, before.eligibility.cinemaIds))
      throw new ActionError("That offer runs at other cinemas too. Ask a super admin.");
    await db
      .update(schema.offers)
      .set({ active: z.boolean().parse(active) })
      .where(eq(schema.offers.id, id));
    await audit(
      actor,
      active ? "offer.enable" : "offer.disable",
      "offer",
      id,
      { active: before.active },
      { active },
    );
    catalogChanged();
  });
}

/** Display order for the offers page and chat, kept in the `offer_order` setting. */
export async function reorderOffers(ids: string[]) {
  return runAction("offers.write", async (actor) => {
    if (actor.role !== "super_admin")
      throw new ActionError("Only an admin can reorder every offer.");
    const order = z.array(z.uuid()).max(500).parse(ids);
    await putSetting("offer_order", { ids: order }, actor.userId);
    await audit(actor, "offer.reorder", "setting", "offer_order", null, { order });
    catalogChanged();
  });
}
