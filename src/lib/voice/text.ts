import type { Language } from "@/lib/types";

/** Client-safe language guess for a piece of text (script first, then common Hinglish/Gujlish words). */
export function guessLanguage(text: string): Language {
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  const t = ` ${text.toLowerCase()} `;
  const guj = [
    " che ",
    " chhe ",
    " ma ",
    " ni ",
    " nu ",
    " no ",
    " kale ",
    " parso ",
    " joie ",
    " joiye ",
    " karvi ",
    " vaage ",
    " kem ",
    " su ",
    " shu ",
  ];
  const hin = [
    " hai ",
    " hain ",
    " mujhe ",
    " chahiye ",
    " kya ",
    " kal ",
    " ke ",
    " mein ",
    " ka ",
    " ki ",
    " nahi ",
    " kitne ",
    " shaam ",
    " raat ",
  ];
  const g = guj.filter((w) => t.includes(w)).length;
  const h = hin.filter((w) => t.includes(w)).length;
  if (g > h && g > 0) return "gujlish";
  if (h > 0) return "hinglish";
  return "en";
}

/** Strips markdown and emoji-ish noise so TTS reads cleanly. */
export function speakableText(text: string, max = 900) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/[*_#>]+/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/₹\s?(\d)/g, "₹$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export const BCP47: Record<Language, string> = {
  en: "en-IN",
  hi: "hi-IN",
  gu: "gu-IN",
  hinglish: "hi-IN",
  gujlish: "gu-IN",
};
