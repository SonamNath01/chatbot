"use server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, assertCinemaScope, runAction } from "@/lib/admin/guard";
import { learnFaqs } from "@/lib/ai/drafts";
import { audit, type Permission } from "@/lib/staff";
import { istDayOfWeek, istMinuteOfDay } from "@/lib/time";

const d = schema.brainDrafts;

async function pending(id: string, kind: "faq" | "translation" | "content" | "coupon") {
  const row = await db.query.brainDrafts.findFirst({
    where: and(eq(d.id, z.uuid().parse(id)), eq(d.kind, kind), eq(d.status, "pending")),
  });
  if (!row) throw new ActionError("This draft was already reviewed.");
  return row;
}

async function close(id: string, status: "approved" | "rejected", userId: string) {
  await db
    .update(d)
    .set({ status, reviewedBy: userId, reviewedAt: new Date() })
    .where(eq(d.id, id));
}

const PERMISSION: Record<"faq" | "translation" | "content" | "coupon", Permission> = {
  faq: "bot.write",
  translation: "bot.write",
  content: "analytics.read",
  coupon: "offers.write",
};

const Kind = z.enum(["faq", "translation", "content", "coupon"]);

export async function rejectDraft(id: string, kind: z.infer<typeof Kind>) {
  const parsed = Kind.safeParse(kind);
  if (!parsed.success) return { ok: false as const, error: "Unknown draft." };
  const k = parsed.data;
  return runAction(PERMISSION[k], async (actor) => {
    const row = await pending(id, k);
    if (k === "coupon") assertCinemaScope(actor, (row.payload as { cinemaId: string }).cinemaId);
    await close(row.id, "rejected", actor.userId);
    await audit(actor, "draft.reject", "brain_draft", row.id, row.payload, null);
  });
}

const FaqInput = z.object({
  id: z.uuid(),
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(10, "Write the answer before approving.").max(1500),
});

/** Turns an approved FAQ draft into a live English FAQ; the next nightly run drafts its Hindi and Gujarati. */
export async function approveFaqDraft(input: z.input<typeof FaqInput>) {
  return runAction("bot.write", async (actor) => {
    const v = FaqInput.parse(input);
    const row = await pending(v.id, "faq");
    const p = row.payload as { topic?: string; examples?: string[] };
    const keywords = [
      ...new Set(
        (p.examples ?? []).flatMap((e) => e.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []),
      ),
    ].slice(0, 12);
    const [{ n }] = await db
      .select({ n: sql<number>`coalesce(max(${schema.faqs.sort}), 0)::int + 1` })
      .from(schema.faqs);
    const faq = {
      topic: p.topic ?? "general",
      question: { en: v.question, hi: v.question, gu: v.question },
      answer: { en: v.answer, hi: v.answer, gu: v.answer },
      keywords,
      sort: n,
    };
    const [created] = await db.insert(schema.faqs).values(faq).returning({ id: schema.faqs.id });
    await close(row.id, "approved", actor.userId);
    await audit(actor, "faq.create", "faq", created.id, null, { ...faq, fromDraft: row.id });
  });
}

const TranslationInput = z.object({
  id: z.uuid(),
  text: z.string().trim().min(1, "Write the translation first.").max(1500),
});

export async function approveTranslation(input: z.input<typeof TranslationInput>) {
  return runAction("bot.write", async (actor) => {
    const v = TranslationInput.parse(input);
    const row = await pending(v.id, "translation");
    const p = row.payload as {
      entity: "faq" | "offer";
      id: string;
      field: string;
      lang: "hi" | "gu";
    };
    const table = p.entity === "faq" ? schema.faqs : schema.offers;
    const fields = p.entity === "faq" ? ["question", "answer"] : ["title", "description"];
    if (!fields.includes(p.field)) throw new ActionError("Unknown field.");
    const col = (table as unknown as Record<string, typeof schema.faqs.question>)[p.field];
    const [before] = await db.select({ v: col }).from(table).where(eq(table.id, p.id));
    if (!before) throw new ActionError(`That ${p.entity} no longer exists.`);
    const after = { ...before.v, [p.lang]: v.text };
    await db
      .update(table)
      .set({ [p.field]: after })
      .where(eq(table.id, p.id));
    await close(row.id, "approved", actor.userId);
    await audit(actor, `${p.entity}.translate`, p.entity, p.id, before.v, after);
  });
}

export async function approveContent(id: string) {
  return runAction("analytics.read", async (actor) => {
    const row = await pending(id, "content");
    await close(row.id, "approved", actor.userId);
    await audit(actor, "content.approve", "brain_draft", row.id, null, row.payload);
  });
}

/** Creates a one-show promo code: same cinema, same day and start time, valid until the show starts. */
export async function approveCoupon(id: string) {
  return runAction("offers.write", async (actor) => {
    const row = await pending(id, "coupon");
    const p = row.payload as {
      showId: string;
      cinemaId: string;
      film: string;
      startsAt: string;
      percent: number;
      code: string;
    };
    assertCinemaScope(actor, p.cinemaId);
    const startsAt = new Date(p.startsAt);
    if (startsAt <= new Date()) throw new ActionError("That show has already started.");
    const minute = istMinuteOfDay(startsAt);
    const title = `${p.percent}% off ${p.film}`;
    const offer = {
      code: p.code,
      kind: "promo" as const,
      title: { en: title, hi: title, gu: title },
      description: {
        en: `For the ${p.film} show only.`,
        hi: `सिर्फ़ ${p.film} के इस शो के लिए।`,
        gu: `ફક્ત ${p.film}ના આ શો માટે.`,
      },
      benefit: { type: "percent" as const, percent: p.percent, appliesTo: "tickets" as const },
      eligibility: {
        cinemaIds: [p.cinemaId],
        daysOfWeek: [istDayOfWeek(startsAt)],
        startMinute: minute,
        endMinute: minute + 1,
      },
      validFrom: new Date(),
      validTo: startsAt,
      usageLimit: 60,
    };
    const [created] = await db
      .insert(schema.offers)
      .values(offer)
      .onConflictDoNothing()
      .returning({ id: schema.offers.id });
    if (!created) throw new ActionError(`The code ${p.code} already exists.`);
    await close(row.id, "approved", actor.userId);
    await audit(actor, "offer.create", "offer", created.id, null, { ...offer, fromDraft: row.id });
  });
}

export async function runFaqLearning() {
  return runAction("bot.write", async (actor) => {
    const n = await learnFaqs();
    await audit(actor, "faq.learn", "brain_draft", null, null, { drafted: n });
    return n;
  });
}
