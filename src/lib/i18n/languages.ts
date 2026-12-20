import type { Language, Locale } from "@/lib/types";

export type Script =
  | "latin"
  | "devanagari"
  | "gujarati"
  | "bengali"
  | "gurmukhi"
  | "odia"
  | "tamil"
  | "telugu"
  | "kannada"
  | "malayalam"
  | "arabic"
  | "olchiki"
  | "meetei"
  | "sinhala"
  | "cyrillic"
  | "japanese"
  | "han"
  | "hangul";

export interface LanguageInfo {
  code: string;
  name: string;
  native: string;
  script: Script;
  rtl?: boolean;
  bcp47: string;
  group: "core" | "indic" | "intl";
  phase: "demo" | "2" | "3";
}

export const LANGUAGES = [
  {
    code: "en",
    name: "English",
    native: "English",
    script: "latin",
    bcp47: "en-IN",
    group: "core",
    phase: "demo",
  },
  {
    code: "hi",
    name: "Hindi",
    native: "हिन्दी",
    script: "devanagari",
    bcp47: "hi-IN",
    group: "core",
    phase: "demo",
  },
  {
    code: "gu",
    name: "Gujarati",
    native: "ગુજરાતી",
    script: "gujarati",
    bcp47: "gu-IN",
    group: "core",
    phase: "demo",
  },
  {
    code: "mr",
    name: "Marathi",
    native: "मराठी",
    script: "devanagari",
    bcp47: "mr-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "ta",
    name: "Tamil",
    native: "தமிழ்",
    script: "tamil",
    bcp47: "ta-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "te",
    name: "Telugu",
    native: "తెలుగు",
    script: "telugu",
    bcp47: "te-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "kn",
    name: "Kannada",
    native: "ಕನ್ನಡ",
    script: "kannada",
    bcp47: "kn-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "ml",
    name: "Malayalam",
    native: "മലയാളം",
    script: "malayalam",
    bcp47: "ml-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "bn",
    name: "Bengali",
    native: "বাংলা",
    script: "bengali",
    bcp47: "bn-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "pa",
    name: "Punjabi",
    native: "ਪੰਜਾਬੀ",
    script: "gurmukhi",
    bcp47: "pa-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "or",
    name: "Odia",
    native: "ଓଡ଼ିଆ",
    script: "odia",
    bcp47: "or-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "ur",
    name: "Urdu",
    native: "اردو",
    script: "arabic",
    rtl: true,
    bcp47: "ur-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "as",
    name: "Assamese",
    native: "অসমীয়া",
    script: "bengali",
    bcp47: "as-IN",
    group: "indic",
    phase: "2",
  },
  {
    code: "brx",
    name: "Bodo",
    native: "बड़ो",
    script: "devanagari",
    bcp47: "brx-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "doi",
    name: "Dogri",
    native: "डोगरी",
    script: "devanagari",
    bcp47: "doi-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "ks",
    name: "Kashmiri",
    native: "کٲشُر",
    script: "arabic",
    rtl: true,
    bcp47: "ks-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "kok",
    name: "Konkani",
    native: "कोंकणी",
    script: "devanagari",
    bcp47: "kok-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "mai",
    name: "Maithili",
    native: "मैथिली",
    script: "devanagari",
    bcp47: "mai-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "mni",
    name: "Manipuri",
    native: "ꯃꯤꯇꯩꯂꯣꯟ",
    script: "meetei",
    bcp47: "mni-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "ne",
    name: "Nepali",
    native: "नेपाली",
    script: "devanagari",
    bcp47: "ne-NP",
    group: "indic",
    phase: "3",
  },
  {
    code: "sa",
    name: "Sanskrit",
    native: "संस्कृतम्",
    script: "devanagari",
    bcp47: "sa-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "sat",
    name: "Santali",
    native: "ᱥᱟᱱᱛᱟᱲᱤ",
    script: "olchiki",
    bcp47: "sat-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "sd",
    name: "Sindhi",
    native: "سنڌي",
    script: "arabic",
    rtl: true,
    bcp47: "sd-IN",
    group: "indic",
    phase: "3",
  },
  {
    code: "ar",
    name: "Arabic",
    native: "العربية",
    script: "arabic",
    rtl: true,
    bcp47: "ar-SA",
    group: "intl",
    phase: "3",
  },
  {
    code: "fr",
    name: "French",
    native: "Français",
    script: "latin",
    bcp47: "fr-FR",
    group: "intl",
    phase: "3",
  },
  {
    code: "de",
    name: "German",
    native: "Deutsch",
    script: "latin",
    bcp47: "de-DE",
    group: "intl",
    phase: "3",
  },
  {
    code: "es",
    name: "Spanish",
    native: "Español",
    script: "latin",
    bcp47: "es-ES",
    group: "intl",
    phase: "3",
  },
  {
    code: "pt",
    name: "Portuguese",
    native: "Português",
    script: "latin",
    bcp47: "pt-BR",
    group: "intl",
    phase: "3",
  },
  {
    code: "ru",
    name: "Russian",
    native: "Русский",
    script: "cyrillic",
    bcp47: "ru-RU",
    group: "intl",
    phase: "3",
  },
  {
    code: "ja",
    name: "Japanese",
    native: "日本語",
    script: "japanese",
    bcp47: "ja-JP",
    group: "intl",
    phase: "3",
  },
  {
    code: "zh",
    name: "Chinese",
    native: "中文",
    script: "han",
    bcp47: "zh-CN",
    group: "intl",
    phase: "3",
  },
  {
    code: "ko",
    name: "Korean",
    native: "한국어",
    script: "hangul",
    bcp47: "ko-KR",
    group: "intl",
    phase: "3",
  },
  {
    code: "si",
    name: "Sinhala",
    native: "සිංහල",
    script: "sinhala",
    bcp47: "si-LK",
    group: "intl",
    phase: "3",
  },
] as const satisfies readonly LanguageInfo[];

export type LangCode = (typeof LANGUAGES)[number]["code"];
export type IndicCode = Extract<(typeof LANGUAGES)[number], { group: "indic" }>["code"];
/** A reply language: a native-script language, Hinglish/Gujlish, or another Indian language typed in English letters. */
export type ChatLang = LangCode | "hinglish" | "gujlish" | `${IndicCode}-Latn`;

export const LIVE_BY_DEFAULT: readonly LangCode[] = ["en", "hi", "gu"];
export const RTL_CODES = LANGUAGES.filter((l) => "rtl" in l && l.rtl).map((l) => l.code);
export const INDIC_CODES = LANGUAGES.filter((l) => l.group === "indic").map(
  (l) => l.code,
) as IndicCode[];

const BY_CODE = new Map<string, LanguageInfo>(LANGUAGES.map((l) => [l.code, l]));
export const languageInfo = (code: string): LanguageInfo | undefined => BY_CODE.get(code);

/** The language a reply style belongs to: ta-Latn → ta, hinglish → hi. */
export function rootOf(lang: ChatLang): LangCode {
  if (lang === "hinglish") return "hi";
  if (lang === "gujlish") return "gu";
  return lang.replace(/-Latn$/, "") as LangCode;
}

export const isRomanised = (lang: ChatLang) =>
  lang === "hinglish" || lang === "gujlish" || lang.endsWith("-Latn");

export function romanisedOf(code: LangCode): ChatLang | null {
  if (code === "hi") return "hinglish";
  if (code === "gu") return "gujlish";
  return (INDIC_CODES as string[]).includes(code) ? (`${code}-Latn` as ChatLang) : null;
}

export const isChatLang = (v: unknown): v is ChatLang =>
  typeof v === "string" &&
  (BY_CODE.has(v) ||
    v === "hinglish" ||
    v === "gujlish" ||
    (/^[a-z]{2,3}-Latn$/.test(v) && (INDIC_CODES as string[]).includes(v.slice(0, -5))));

/** The stored conversation language (DB enum) for a reply language. */
export function baseLanguage(lang: ChatLang): Language {
  if (lang === "hi" || lang === "gu" || lang === "hinglish" || lang === "gujlish") return lang;
  return "en";
}

/** Locale used for catalogue names and FAQ answers, which exist in en/hi/gu only. */
export const catalogLocale = (lang: ChatLang): Locale =>
  lang === "gu" ? "gu" : lang === "hi" ? "hi" : "en";

export const dirOf = (lang: ChatLang): "rtl" | "ltr" =>
  !isRomanised(lang) && languageInfo(lang)?.rtl ? "rtl" : "ltr";

/** BCP-47 tag for Web Speech STT/TTS. Romanised styles use the root language's voice. */
export const bcp47Of = (lang: ChatLang) => languageInfo(rootOf(lang))?.bcp47 ?? "en-IN";
