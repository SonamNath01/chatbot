import type { Language, Locale } from "@/lib/types";

const GU = /[\u0A80-\u0AFF]/g;
const DEVA = /[\u0900-\u097F]/g;
const LATIN = /[A-Za-z]/g;

/** Romanised Gujarati markers (weight 2 = nearly exclusive to Gujarati). */
const GUJLISH: Record<string, number> = {
  che: 2, chhe: 2, chhey: 2, nathi: 2, joie: 2, joiye: 2, joiee: 2, joiae: 2, kem: 2, shu: 1, su: 1, mare: 2, mane: 2, tame: 2, tamne: 2,
  tamaru: 2, maru: 2, amne: 2, apde: 2, aapde: 2, ni: 1, nu: 1, no: 0, ma: 1, kale: 2, kaale: 2, aavtikale: 2, avtikale: 2, aaje: 2, aje: 2,
  vaage: 2, vage: 2, vagye: 2, bapore: 2, savare: 2, saanje: 2, sanje: 2, raate: 2, hu: 1, haa: 1, nai: 1, karvi: 2, karvu: 2, karvanu: 2,
  levi: 2, levu: 2, levani: 2, aapo: 2, aapjo: 2, aavjo: 2, ane: 2, pan: 1, thi: 1, sathe: 2, ketla: 2, ketli: 2, ketlu: 2, kyare: 2,
  kevi: 2, kevu: 2, jovi: 2, jovu: 2, jaishu: 2, chalo: 0, batavo: 2, bolo: 0, saru: 2, majama: 2, kai: 1, koi: 0, parmdivase: 2, rupiya: 0,
  kari: 2, ha: 1, thase: 2, hoy: 2, hase: 2, gami: 2, gamse: 2, mukvi: 2, rad: 1, emaa: 2, ema: 1, tya: 1, ahiya: 2, kya: 0, hatu: 2, hati: 2,
};

/** Romanised Hindi markers. */
const HINGLISH: Record<string, number> = {
  hai: 2, hain: 2, hoon: 2, mujhe: 2, muje: 2, humein: 2, hume: 2, chahiye: 2, chahie: 2, chaiye: 2, chahte: 2, kya: 1, mein: 1, ka: 1,
  ki: 1, ke: 1, ko: 1, nahi: 2, nahin: 2, nai: 0, karo: 2, karna: 2, karni: 2, karein: 2, kardo: 2, dena: 2, dijiye: 2, aaj: 1, kal: 1,
  shaam: 2, sham: 1, subah: 2, dopahar: 2, kitne: 2, kitna: 2, kitni: 2, kaise: 2, kab: 2, kahan: 2, wala: 2, wali: 2, wale: 2, bhi: 1, aur: 2,
  liye: 2, hoga: 2, hogi: 2, tha: 1, theek: 2, thik: 1, accha: 2, acha: 2, achha: 2, haan: 2, batao: 2, bataiye: 2, dikhao: 2,
  sakta: 2, sakte: 2, sakti: 2, baje: 2, bje: 2, raha: 2, rahi: 2, rahe: 2, gaya: 2, gaye: 2, yeh: 2, ye: 1, woh: 2, wo: 1, abhi: 2, sabse: 2,
  sasta: 2, sasti: 2, paise: 1, rupaye: 2, parson: 2, kripya: 2, bhai: 0, mera: 2, meri: 2, mere: 2, apna: 2, apni: 2, hum: 1, tum: 1, aap: 1,
  kar: 2, koi: 1, kaun: 2, kaunsa: 2, kaunsi: 2, chalega: 2, milega: 2, milegi: 2, chahta: 2, chahti: 2, kijiye: 2, karwa: 2, karwana: 2,
};

const ENGLISH = new Set([
  "the", "is", "are", "please", "want", "tickets", "ticket", "show", "shows", "tomorrow", "tonight", "for", "i", "my", "what", "when", "can",
  "book", "seats", "seat", "movie", "movies", "film", "near", "any", "how", "much", "cancel", "refund", "today", "evening", "morning", "and",
  "with", "where", "time", "times", "need", "get", "do", "you", "have", "there", "which", "cheapest", "best", "this", "that", "of", "in", "on",
]);

export interface LanguageGuess {
  language: Language;
  script: "gujarati" | "devanagari" | "latin" | "mixed" | "none";
  confidence: number;
}

export function detectLanguage(text: string, previous?: Language | null): LanguageGuess {
  const gu = text.match(GU)?.length ?? 0;
  const deva = text.match(DEVA)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  if (gu > 0 && gu >= deva) return { language: "gu", script: latin > gu ? "mixed" : "gujarati", confidence: Math.min(1, 0.6 + gu / 20) };
  if (deva > 0) return { language: "hi", script: latin > deva ? "mixed" : "devanagari", confidence: Math.min(1, 0.6 + deva / 20) };
  if (!latin) return { language: previous ?? "en", script: "none", confidence: 0 };

  const words = text.toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  let g = 0;
  let h = 0;
  let e = 0;
  for (const w of words) {
    g += GUJLISH[w] ?? 0;
    h += HINGLISH[w] ?? 0;
    if (ENGLISH.has(w)) e += 1;
  }
  if (g === 0 && h === 0) {
    if (e === 0 && previous) return { language: previous, script: "latin", confidence: 0.2 };
    return { language: "en", script: "latin", confidence: Math.min(1, 0.4 + e / 6) };
  }
  if (g >= 2 && g > h) return { language: "gujlish", script: "latin", confidence: Math.min(1, 0.5 + (g - h) / 6) };
  if (h >= 2 && h >= g) return { language: "hinglish", script: "latin", confidence: Math.min(1, 0.5 + (h - g) / 6) };
  if (previous === "gujlish" || previous === "hinglish") return { language: previous, script: "latin", confidence: 0.3 };
  return { language: e >= 2 ? "en" : g > h ? "gujlish" : "hinglish", script: "latin", confidence: 0.3 };
}

/** UI locale used for templates, catalogue names and TTS voices. */
export const localeOf = (l: Language): Locale => (l === "gu" ? "gu" : l === "hi" ? "hi" : "en");

/** How the model should write its reply. */
export function replyInstruction(l: Language) {
  switch (l) {
    case "gu":
      return "Reply in Gujarati using Gujarati script (ગુજરાતી). Keep film titles, cinema names, seat codes and booking IDs in Latin script.";
    case "hi":
      return "Reply in Hindi using Devanagari script (हिन्दी). Keep film titles, cinema names, seat codes and booking IDs in Latin script.";
    case "gujlish":
      return "Reply in Gujlish: conversational Gujarati written in Latin script, mixed with English the way the user writes (e.g. 'Haa, kal raate 9 vaage na show ma 2 recliner che.').";
    case "hinglish":
      return "Reply in Hinglish: conversational Hindi written in Latin script, mixed with English the way the user writes (e.g. 'Haan, kal raat 9 baje ke show mein 2 recliner available hain.').";
    default:
      return "Reply in English (Indian English, warm and short).";
  }
}
