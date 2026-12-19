import { z } from "zod";
import { getSessionId, HttpError, ok, rateLimit, route } from "@/lib/http";
import { transcribeAudio, VoiceUnavailable } from "@/lib/voice/server";

const MAX_BYTES = 2_500_000;
const Hint = z.enum(["en", "hi", "gu", "hinglish", "gujlish"]).optional();

/** Speech-to-text for the chat mic. multipart/form-data: `audio` (Blob), `hint` (language). */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("voice-stt", 20, 60, sessionId);
  await rateLimit("voice-stt-ip", 60, 60);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64_000)
    throw new HttpError(413, "TOO_LONG", "That recording is a bit long. Keep it under a minute.");
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0)
    throw new HttpError(400, "NO_AUDIO", "No audio received.");
  if (audio.size > MAX_BYTES)
    throw new HttpError(413, "TOO_LONG", "That recording is a bit long. Keep it under a minute.");
  if (audio.type && !audio.type.startsWith("audio/"))
    throw new HttpError(415, "NOT_AUDIO", "That doesn't look like a voice recording.");
  const hint = Hint.safeParse(form?.get("hint") ?? undefined);
  try {
    const result = await transcribeAudio(
      new Uint8Array(await audio.arrayBuffer()),
      audio.type || "audio/webm",
      hint.success ? hint.data : undefined,
    );
    return ok(result);
  } catch (e) {
    if (e instanceof VoiceUnavailable)
      throw new HttpError(503, "VOICE_UNAVAILABLE", "Voice isn't available right now.");
    console.error("[voice] stt failed:", String((e as Error).message).slice(0, 300));
    throw new HttpError(502, "STT_FAILED", "We couldn't make that out. Try again, or type it.");
  }
});
