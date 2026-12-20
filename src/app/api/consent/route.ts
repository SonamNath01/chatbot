import { z } from "zod";
import {
  currentConsent,
  recordConsent,
  sessionSubject,
  verifiedGuardian,
} from "@/lib/care/consent";
import { customerSession } from "@/lib/care/privacy";
import { maskPhone, OPTIONAL_PURPOSES, type Purpose } from "@/lib/care/rules";
import { getSessionId, HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  choices: z.partialRecord(z.enum(OPTIONAL_PURPOSES as [Purpose, ...Purpose[]]), z.boolean()),
  source: z.enum(["popup", "centre", "chat"]),
  age: z.enum(["adult", "minor"]).optional(),
  parentOtpId: z.uuid().optional(),
});

async function subjects() {
  const sessionId = await getSessionId();
  const customer = await customerSession();
  return {
    sessionId,
    customer,
    list: [customer?.phone, sessionSubject(sessionId)].filter((s): s is string => !!s),
  };
}

/** Current choices: the signed-in mobile's if there is one, otherwise this browser's. */
export const GET = route(async () => {
  const { list, customer } = await subjects();
  return ok({
    choices: await currentConsent(list[0]),
    phone: customer ? maskPhone(customer.phone) : null,
  });
});

/** Records a consent, change or withdrawal (append-only). Under-18s need a parent's verified code first. */
export const POST = route(async (req: Request) => {
  const { sessionId, list, customer } = await subjects();
  await rateLimit("consent", 30, 600, sessionId);
  const body = await parseJson(req, Body);
  const granting = Object.values(body.choices).some(Boolean);
  let guardian: string | null = null;
  if (body.age === "minor" && granting) {
    guardian = body.parentOtpId ? await verifiedGuardian(sessionId, body.parentOtpId) : null;
    if (!guardian)
      throw new HttpError(403, "PARENT_REQUIRED", "A parent or guardian needs to agree first.");
  }
  const logged = await recordConsent(list, body.choices, body.source, {
    minor: body.age === "minor",
    guardian,
  });
  return ok({
    logged,
    choices: await currentConsent(list[0]),
    phone: customer ? maskPhone(customer.phone) : null,
  });
});
