import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getAccountSettings } from "@/lib/account/config";
import { resumeLink, signResume } from "@/lib/account/resume";
import { getSessionId, HttpError, rateLimit, route } from "@/lib/http";

const LEAD = {
  en: "Continue my Max Cinema chat:",
  hi: "मेरी मैक्स सिनेमा चैट आगे बढ़ाएँ:",
  gu: "મારી મેક્સ સિનેમા ચેટ આગળ વધારો:",
};

/**
 * Cross-device continuity: `GET /api/me/resume?c=<conversationId>` redirects to wa.me with a signed,
 * 24-hour resume token pre-filled. Only the browser that owns the web conversation gets a link.
 */
export const GET = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("me-resume", 20, 600, sessionId);
  const id = new URL(req.url).searchParams.get("c") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "NOT_FOUND", "Not found");
  const conv = await db.query.conversations.findFirst({ where: eq(schema.conversations.id, id) });
  if (!conv || conv.channel !== "web" || conv.sessionId !== sessionId)
    throw new HttpError(404, "NOT_FOUND", "Not found");
  const lang = conv.language === "hi" || conv.language === "gu" ? conv.language : "en";
  const { whatsappNumber } = await getAccountSettings();
  return Response.redirect(resumeLink(whatsappNumber, signResume(conv.id), LEAD[lang]), 302);
});
