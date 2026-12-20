"use server";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/admin/guard";
import { DEFAULT_CANNED } from "@/lib/admin/canned";
import { getSetting, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const Reply = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Give it a short label.")
    .max(24, "Keep the label under 24 characters."),
  text: z.string().trim().min(2, "Write the reply.").max(600),
});
const Canned = z.object({
  en: z.array(Reply).max(20),
  hi: z.array(Reply).max(20),
  gu: z.array(Reply).max(20),
});

export async function saveCanned(input: z.input<typeof Canned>) {
  return runAction("catalog.write", async (actor) => {
    if (actor.cinemaId && actor.role !== "super_admin")
      throw new ActionError("Canned replies are shared by every cinema. Ask head office.");
    const v = Canned.parse(input);
    const before = await getSetting("canned_replies", DEFAULT_CANNED);
    await putSetting("canned_replies", v, actor.userId);
    await audit(actor, "canned.update", "setting", "canned_replies", before, v);
  });
}
