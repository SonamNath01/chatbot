import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createComplaint } from "@/lib/care/complaints";
import { NchComplaint, nchCategory, verifyNchSignature } from "@/lib/care/nch";
import { HttpError, ok, rateLimit, route } from "@/lib/http";

/**
 * National Consumer Helpline convergence: their complaints land on the same desk.
 * Signed with NCH_WEBHOOK_SECRET; de-duplicated by docket number. See docs/streams/care.md.
 */
export const POST = route(async (req: Request) => {
  await rateLimit("nch", 120, 60);
  const raw = await req.text();
  if (raw.length > 20_000) throw new HttpError(413, "TOO_LARGE", "Payload too large.");
  if (!verifyNchSignature(raw, req.headers.get("x-nch-signature"), process.env.NCH_WEBHOOK_SECRET))
    throw new HttpError(401, "BAD_SIGNATURE", "Signature check failed.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Body must be JSON.");
  }
  const nch = NchComplaint.parse(json);
  const existing = await db.query.complaints.findFirst({
    where: eq(schema.complaints.externalRef, `NCH:${nch.docketNumber}`),
  });
  if (existing) return ok({ ref: existing.ref, duplicate: true });
  const { complaint } = await createComplaint({
    category: nchCategory(nch),
    description: nch.description,
    channel: "nch",
    name: nch.complainantName,
    phone: nch.mobile,
    email: nch.email,
    bookingCode: nch.bookingId,
    externalRef: `NCH:${nch.docketNumber}`,
  });
  return ok({ ref: complaint.ref, acknowledgeBy: complaint.ackDueAt }, { status: 201 });
});
