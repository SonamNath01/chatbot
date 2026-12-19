"use server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { runAction } from "@/lib/admin/guard";
import type { Notice } from "@/lib/admin/site-settings";
import { getSetting, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const line = z.string().trim().max(200);
const Notices = z
  .array(
    z
      .object({
        id: z.string().min(1).max(40),
        from: day,
        to: day,
        message: z.object({ en: line.min(4, "Write the English notice."), hi: line, gu: line }),
      })
      .refine((n) => n.from <= n.to, {
        message: "The notice ends before it starts.",
        path: ["to"],
      }),
  )
  .max(12);

export async function saveNotices(input: z.input<typeof Notices>) {
  return runAction("catalog.write", async (actor) => {
    const items = Notices.parse(input);
    const before = await getSetting<{ items: Notice[] }>("notices", { items: [] });
    await putSetting("notices", { items }, actor.userId);
    await audit(actor, "notices.update", "setting", "notices", before, { items });
    updateTag("site-settings");
  });
}
