import { z } from "zod";
import { createRightsRequest, customerSession, listRightsRequests } from "@/lib/care/privacy";
import { RIGHTS } from "@/lib/care/rules";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";
import { isLocale } from "@/lib/i18n";

const Body = z.object({
  kind: z.enum(RIGHTS),
  details: z.string().trim().max(2000).default(""),
  locale: z.string().optional(),
});

async function signedIn() {
  const s = await customerSession();
  if (!s) throw new HttpError(401, "UNAUTHENTICATED", "Sign in with your mobile first.");
  return s;
}

export const GET = route(async () =>
  ok({ requests: await listRightsRequests((await signedIn()).phone) }),
);

/** See, correct, delete, nominate or grievance. Tracked against a 90-day deadline. */
export const POST = route(async (req: Request) => {
  const s = await signedIn();
  await rateLimit("rights-request", 5, 3600, s.phone);
  const body = await parseJson(req, Body);
  if (body.kind === "nominate" && body.details.length < 5)
    throw new HttpError(422, "NOMINEE_REQUIRED", "Add your nominee's name and mobile.");
  const r = await createRightsRequest(
    s.phone,
    body.kind,
    body.details,
    isLocale(body.locale) ? body.locale : "en",
  );
  return ok(
    { request: { ref: r.ref, kind: r.kind, status: r.status, dueAt: r.dueAt } },
    { status: 201 },
  );
});
