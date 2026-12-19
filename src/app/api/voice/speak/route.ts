import { z } from "zod";
import { getSessionId, HttpError, parseJson, rateLimit, route } from "@/lib/http";
import { synthesizeSpeech, VoiceUnavailable } from "@/lib/voice/server";

const Body = z.object({
  text: z.string().trim().min(1).max(2000),
  language: z.enum(["en", "hi", "gu", "hinglish", "gujlish"]),
});

/** Text-to-speech for assistant replies. Returns audio/wav, cached in memory by text hash. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("voice-tts", 40, 60, sessionId);
  await rateLimit("voice-tts-ip", 120, 60);
  const { text, language } = await parseJson(req, Body);
  try {
    const { wav, key } = await synthesizeSpeech(text, language);
    return new Response(wav as BodyInit, {
      headers: {
        "content-type": "audio/wav",
        "content-length": String(wav.byteLength),
        "cache-control": "private, max-age=86400",
        etag: `"${key}"`,
      },
    });
  } catch (e) {
    if (e instanceof VoiceUnavailable)
      throw new HttpError(503, "VOICE_UNAVAILABLE", "Voice isn't available right now.");
    console.error("[voice] tts failed:", String((e as Error).message).slice(0, 300));
    throw new HttpError(502, "TTS_FAILED", "We couldn't read that aloud just now.");
  }
});
