import { z } from "zod";
import { runTurn } from "@/lib/bot/engine";
import { isChatLang, type ChatLang } from "@/lib/i18n/languages";
import { getSessionId, HttpError, parseJson, rateLimit, route } from "@/lib/http";

export const maxDuration = 60;

const LANGS = ["en", "hi", "gu", "hinglish", "gujlish"] as const;
const id = z.string().max(64).optional();

const Body = z.object({
  conversationId: z.string().uuid().nullish(),
  message: z.string().max(2000).default(""),
  display: z.string().max(200).optional(),
  language: z.enum(LANGS).optional(),
  locale: z.enum(["en", "hi", "gu"]).optional(),
  lang: z.custom<ChatLang>(isChatLang).optional(),
  page: z
    .object({
      path: z.string().max(300).optional(),
      filmSlug: id,
      filmId: id,
      showId: id,
      cinemaSlug: id,
      cinemaId: id,
    })
    .optional(),
  viaVoice: z.boolean().optional(),
  action: z
    .object({
      type: z.string().min(1).max(40),
      payload: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

/** Streams one assistant turn as NDJSON `ChatStreamEvent` lines. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("chat", 40, 60, sessionId);
  await rateLimit("chat-ip", 150, 60);
  const b = await parseJson(req, Body);
  if (!b.message.trim() && !b.action)
    throw new HttpError(422, "EMPTY_MESSAGE", "Say something first.");
  const events = runTurn({
    channel: "web",
    sessionId,
    conversationId: b.conversationId ?? undefined,
    message: b.message,
    display: b.display,
    action: b.action,
    language: b.language ?? b.locale,
    lang: b.lang,
    viaVoice: b.viaVoice,
    page: b.page,
  });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(enc.encode(`${JSON.stringify(value)}\n`));
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
});
