import { z } from "zod";
import { db, schema } from "@/db";
import { ensureProfile, updateProfile } from "@/lib/account/profile";
import { requirePhone } from "@/lib/account/session";
import { ok, parseJson, rateLimit, route } from "@/lib/http";

const Flag = z.boolean().optional();
const Body = z.object({
  name: z.string().trim().max(80).nullable().optional(),
  email: z
    .email()
    .max(200)
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  language: z.enum(["en", "hi", "gu"]).optional(),
  birthday: z
    .string()
    .regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Use MM-DD.")
    .nullable()
    .optional(),
  prefs: z
    .object({
      cinemaId: z.uuid().nullable().optional(),
      category: z.enum(["classic", "prime", "recliner"]).nullable().optional(),
      seats: z.object({ aisle: Flag, middle: Flag, back: Flag, exit: Flag }).optional(),
    })
    .optional(),
  consents: z.object({ offers: Flag, recovery: Flag, personal: Flag }).optional(),
  follows: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
});

export const GET = route(async () => {
  const p = await ensureProfile(await requirePhone());
  return ok({ profile: { ...p, push: p.push.length } });
});

export const PATCH = route(async (req: Request) => {
  const phone = await requirePhone();
  await rateLimit("me-profile", 60, 600, phone);
  const body = await parseJson(req, Body);
  const before = await ensureProfile(phone);
  if (before.birthday && body.birthday !== undefined && body.birthday !== before.birthday)
    delete body.birthday;
  const p = await updateProfile(phone, {
    ...body,
    prefs: body.prefs ? { ...before.prefs, ...body.prefs } : undefined,
    consents: body.consents ? { ...before.consents, ...body.consents } : undefined,
    follows: body.follows ? [...new Set(body.follows)] : undefined,
  });
  if (body.consents)
    await db.insert(schema.analyticsEvents).values({
      name: "consent_change",
      channel: "web",
      props: { source: "my_max", ...body.consents },
    });
  return ok({ profile: { ...p, push: p.push.length } });
});
