import { z } from "zod";
import { customerView, findComplaintForCustomer } from "@/lib/care/complaints";
import { parseRef } from "@/lib/care/rules";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z
  .object({
    ref: z.string().trim().min(8).max(40),
    contact: z.string().trim().min(5).max(200).optional(),
    token: z.string().trim().max(64).optional(),
  })
  .refine((b) => b.contact || b.token);

/** Complaint status for its owner: the reference plus the mobile/email used, or the link token. */
export const POST = route(async (req: Request) => {
  await rateLimit("track-complaint", 20, 600);
  const body = await parseJson(req, Body);
  const ref = parseRef(body.ref);
  if (!ref) throw new HttpError(404, "NOT_FOUND", "No complaint matches that reference.");
  await rateLimit("track-complaint-ref", 10, 600, ref);
  const c = await findComplaintForCustomer(ref, body);
  if (!c) throw new HttpError(404, "NOT_FOUND", "No complaint matches that reference.");
  return ok(await customerView(c));
});
