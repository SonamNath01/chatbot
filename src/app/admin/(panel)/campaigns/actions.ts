"use server";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { consented } from "@/lib/account/profile";
import { after } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, runAction } from "@/lib/admin/guard";
import { sendCampaign } from "@/lib/notify/account";
import { audit } from "@/lib/staff";

const line = (max: number, what: string) => z.string().trim().min(3, what).max(max);
const Campaign = z.object({
  title: z.object({
    en: line(60, "Write the English title."),
    hi: line(60, "Write the Hindi title."),
    gu: line(60, "Write the Gujarati title."),
  }),
  body: z.object({
    en: line(300, "Write the English message."),
    hi: line(300, "Write the Hindi message."),
    gu: line(300, "Write the Gujarati message."),
  }),
  url: z
    .string()
    .trim()
    .regex(/^\/[a-z0-9/_-]*$/i, "Use a site path like /offers or /movies/some-film."),
});

/** Opted-in customers only: everyone else is skipped by the consent filter in `sendCampaign`. */
export async function sendOfferCampaign(input: z.input<typeof Campaign>) {
  return runAction("offers.write", async (staff) => {
    if (staff.cinemaId && staff.role !== "super_admin")
      throw new ActionError("Campaigns go to every cinema's customers, so head office sends them.");
    const c = Campaign.parse(input);
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.customerProfiles)
      .where(consented("marketing"));
    const id = randomUUID();
    await audit(staff, "campaign.send", "campaign", id, null, { ...c, audience: n });
    after(() => sendCampaign({ id, ...c }).catch(() => {}));
    return { audience: n };
  });
}
