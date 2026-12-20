"use server";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/admin/guard";
import { EMBED_KEY, forgetEmbedOrigins, normaliseOrigin, type EmbedSettings } from "@/lib/embed";
import { getSetting, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const Origins = z.array(z.string().trim().min(1).max(200)).max(20, "Keep it to 20 sites.");

export async function saveEmbedOrigins(input: string[]) {
  return runAction("brand.write", async (actor) => {
    const raw = Origins.parse(input);
    const bad = raw.filter((o) => !normaliseOrigin(o));
    if (bad.length)
      throw new ActionError(
        `${bad[0]} isn't a site address. Use https://www.example.in (http only for localhost).`,
        { origins: bad.join(", ") },
      );
    const origins = [...new Set(raw.map((o) => normaliseOrigin(o)!))];
    const before = await getSetting<EmbedSettings>(EMBED_KEY, { origins: [] });
    await putSetting(EMBED_KEY, { origins }, actor.userId);
    await audit(actor, "embed.origins", "setting", EMBED_KEY, before, { origins });
    forgetEmbedOrigins();
    return origins;
  });
}
