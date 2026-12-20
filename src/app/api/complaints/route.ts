import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { createComplaint, customerView } from "@/lib/care/complaints";
import { CATEGORIES } from "@/lib/care/rules";
import {
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MAX_FILES,
  sniffImage,
  storageReady,
} from "@/lib/care/storage";
import { getSessionId, HttpError, ok, rateLimit, route } from "@/lib/http";
import { isLocale } from "@/lib/i18n";

const PHONE = /^[+\d][\d\s-]{9,15}$/;
const Body = z
  .object({
    category: z.enum(CATEGORIES),
    description: z.string().trim().min(10).max(4000),
    bookingCode: z.string().trim().max(20).optional(),
    cinemaId: z.uuid().optional(),
    name: z.string().trim().max(120).optional(),
    phone: z.string().trim().regex(PHONE).optional(),
    email: z.email().max(200).optional(),
    anonymous: z.boolean().default(false),
    conversationId: z.uuid().optional(),
    locale: z.string().optional(),
  })
  .refine((b) => (b.anonymous && b.category === "safety") || b.phone || b.email, {
    path: ["contact"],
    message: "Add a mobile or an email so we can reply.",
  });

const blank = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v : undefined);

/** Raise a complaint (multipart: fields plus up to 3 `photo` images). Safety reports may be anonymous. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("complaint", 5, 600, sessionId);
  await rateLimit("complaint-ip", 20, 600);
  if (
    Number(req.headers.get("content-length") ?? 0) >
    EVIDENCE_MAX_FILES * EVIDENCE_MAX_BYTES + 100_000
  )
    throw new HttpError(413, "TOO_LARGE", "Photos can be up to 5 MB each.");
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, "INVALID_FORM", "Send the complaint as a form.");
  const body = Body.parse({
    category: form.get("category"),
    description: form.get("description"),
    bookingCode: blank(form.get("bookingCode")),
    cinemaId: blank(form.get("cinemaId")),
    name: blank(form.get("name")),
    phone: blank(form.get("phone")),
    email: blank(form.get("email")),
    anonymous: form.get("anonymous") === "true",
    conversationId: blank(form.get("conversationId")),
    locale: blank(form.get("locale")),
  });
  const photos = form.getAll("photo").filter((p): p is File => p instanceof File && p.size > 0);
  if (photos.length > EVIDENCE_MAX_FILES)
    throw new HttpError(422, "TOO_MANY_PHOTOS", "Up to 3 photos.");
  const files = [];
  for (const p of photos) {
    if (p.size > EVIDENCE_MAX_BYTES)
      throw new HttpError(413, "TOO_LARGE", "Photos can be up to 5 MB each.");
    const bytes = new Uint8Array(await p.arrayBuffer());
    const mime = sniffImage(bytes);
    if (!mime) throw new HttpError(415, "NOT_IMAGE", "Only JPG, PNG or WebP photos.");
    files.push({ bytes, mime });
  }
  if (files.length && !storageReady())
    throw new HttpError(
      503,
      "NO_STORAGE",
      "Photos can't be stored right now. Send it without them.",
    );
  const found = body.conversationId
    ? await db.query.conversations.findFirst({
        where: eq(schema.conversations.id, body.conversationId),
      })
    : null;
  const conv = found?.sessionId === sessionId ? found : null;
  const { complaint } = await createComplaint({
    ...body,
    conversationId: conv?.id ?? null,
    channel: body.category === "safety" ? "safety" : conv ? "chat" : "web",
    pageLocale: isLocale(body.locale) ? body.locale : undefined,
    sessionId,
    files,
  });
  return ok(await customerView(complaint), { status: 201 });
});
