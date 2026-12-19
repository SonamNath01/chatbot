"use server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { runAction } from "@/lib/admin/guard";
import { DEFAULT_BRAND, HEX, LOGO_URL } from "@/lib/admin/site-settings";
import { getSetting, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const hex = z.string().regex(HEX, "Use a colour like #f3b65b.");
const Brand = z.object({
  accent: hex,
  accentInk: hex,
  background: hex,
  text: hex,
  logoUrl: z.union([
    z.literal(""),
    z.string().trim().max(500).regex(LOGO_URL, "Use an https:// link or a /path on this site."),
  ]),
  mascot: z.boolean(),
});

export async function saveBrand(input: z.input<typeof Brand>) {
  return runAction("brand.write", async (actor) => {
    const v = Brand.parse(input);
    const before = await getSetting("brand", DEFAULT_BRAND);
    await putSetting("brand", v, actor.userId);
    await audit(actor, "brand.update", "setting", "brand", before, v);
    updateTag("site-settings");
  });
}
