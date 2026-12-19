"use server";
import { z } from "zod";
import { db, schema } from "@/db";
import { rateLimit } from "@/lib/http";

export type NotifyState = { status: "idle" | "done" | "invalid" | "error" };

const input = z.object({
  filmId: z.uuid(),
  contact: z
    .string()
    .trim()
    .max(120)
    .transform((v) =>
      /^[+\d][\d\s-]+$/.test(v)
        ? v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "")
        : v.toLowerCase(),
    )
    .refine((v) => /^[6-9]\d{9}$/.test(v) || z.email().safeParse(v).success),
});

export async function notifyMe(_: NotifyState, form: FormData): Promise<NotifyState> {
  const parsed = input.safeParse({ filmId: form.get("filmId"), contact: form.get("contact") });
  if (!parsed.success) return { status: "invalid" };
  try {
    await rateLimit("notify", 6, 600);
    await db.insert(schema.notifyRequests).values(parsed.data).onConflictDoNothing();
    return { status: "done" };
  } catch {
    return { status: "error" };
  }
}
