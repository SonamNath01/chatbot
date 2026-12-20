import "server-only";
import { createHash } from "node:crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { recordAiUsage } from "@/lib/ai/budget";
import type { Language } from "@/lib/types";
import { BCP47, speakableText } from "./text";
import { pcmToWav, rateFromMime } from "./wav";

export class VoiceUnavailable extends Error {}

let client: GoogleGenAI | null = null;
function ai() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new VoiceUnavailable("Voice is not configured");
  return (client ??= new GoogleGenAI({ apiKey: key, apiVersion: "v1beta" }));
}

const LANGS: Language[] = ["en", "hi", "gu", "hinglish", "gujlish"];

const TRANSCRIBE_PROMPT = `You transcribe short voice messages sent to a cinema booking assistant in Gujarat, India.
Speakers use English, Hindi, Gujarati, or mix them (Hinglish / Gujlish).
Rules:
- Write exactly what was said. Do not answer, translate or summarise.
- Gujarati speech: Gujarati script. Hindi speech: Devanagari script. Everyday English loanwords (ticket, show, seat, booking, movie) do not make it mixed: keep them in that script, e.g. "મારે કાલે બે ટિકિટ જોઈએ છે".
- Use Latin script (Hinglish/Gujlish) only when the speaker clearly code-switches with English phrases, the way people type on WhatsApp, e.g. "kal raat ni show ma 2 recliner seats available che?".
- Keep numbers as digits, times like "9 vaage" or "9 baje" as spoken, film titles as spoken.
- If there is no speech, return an empty text.
Return JSON: {"text": string, "language": "en"|"hi"|"gu"|"hinglish"|"gujlish"}.`;

export async function transcribeAudio(
  audio: Uint8Array,
  mimeType: string,
  hint?: Language,
): Promise<{ text: string; language: Language }> {
  const res = await ai().models.generateContent({
    model: process.env.GEMINI_STT_MODEL || process.env.GEMINI_MODEL || "gemini-flash-latest",
    contents: [
      {
        role: "user",
        parts: [
          {
            text:
              TRANSCRIBE_PROMPT +
              (hint
                ? `\nThe site is currently shown in "${hint}"; use it only as a weak hint.`
                : ""),
          },
          {
            inlineData: {
              mimeType: mimeType.split(";")[0] || "audio/webm",
              data: Buffer.from(audio).toString("base64"),
            },
          },
        ],
      },
    ],
    config: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: { text: { type: Type.STRING }, language: { type: Type.STRING, enum: LANGS } },
        required: ["text", "language"],
      },
    },
  });
  await recordAiUsage("stt", res.usageMetadata?.totalTokenCount);
  const parsed = JSON.parse(res.text ?? "{}") as { text?: string; language?: string };
  const language = (LANGS as string[]).includes(parsed.language ?? "")
    ? (parsed.language as Language)
    : "en";
  return { text: (parsed.text ?? "").trim().slice(0, 1000), language };
}

const VOICE: Record<Language, string> = {
  en: "Sulafat",
  hinglish: "Sulafat",
  hi: "Sulafat",
  gu: "Sulafat",
  gujlish: "Sulafat",
};
const STYLE: Record<Language, string> = {
  en: "Say this warmly and briskly, like a friendly box-office host in India, with a natural Indian English accent:",
  hinglish:
    "Say this warmly and casually in natural Hinglish, like a friendly box-office host from Gujarat:",
  hi: "इसे गर्मजोशी से, स्वाभाविक हिंदी में, एक दोस्ताना बॉक्स-ऑफ़िस होस्ट की तरह बोलिए:",
  gu: "આ ઉમળકાથી, સ્વાભાવિક ગુજરાતીમાં, એક મૈત્રીપૂર્ણ બૉક્સ-ઑફિસ હોસ્ટની જેમ બોલો:",
  gujlish:
    "Say this warmly and casually in natural Gujarati-English mix, like a friendly box-office host from Ahmedabad:",
};

const cache = new Map<string, Uint8Array>();
const CACHE_MAX = 120;

export function speechCacheKey(text: string, language: Language) {
  return createHash("sha256")
    .update(`${language}|${VOICE[language]}|${text}`)
    .digest("hex")
    .slice(0, 32);
}

export async function synthesizeSpeech(
  raw: string,
  language: Language,
): Promise<{ wav: Uint8Array; key: string }> {
  const text = speakableText(raw);
  const key = speechCacheKey(text, language);
  const hit = cache.get(key);
  if (hit) return { wav: hit, key };

  const run = (withLang: boolean) =>
    ai().models.generateContent({
      model: process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts",
      contents: [{ role: "user", parts: [{ text: `${STYLE[language]}\n\n${text}` }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE[language] } },
          ...(withLang ? { languageCode: BCP47[language] } : {}),
        },
      },
    });
  const res = await run(true).catch(() => run(false));
  await recordAiUsage("tts", res.usageMetadata?.totalTokenCount);
  const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error("No audio returned");
  const pcm = Uint8Array.from(Buffer.from(part.inlineData.data, "base64"));
  const mime = part.inlineData.mimeType ?? "";
  const wav = mime.includes("wav") ? pcm : pcmToWav(pcm, rateFromMime(mime));
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, wav);
  return { wav, key };
}
