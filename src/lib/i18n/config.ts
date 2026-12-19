export const LOCALES = ["en", "gu", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "ivl_lang";
export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", gu: "ગુજરાતી", hi: "हिन्दी" };
export const INTL_LOCALE: Record<Locale, string> = { en: "en-IN", gu: "gu-IN", hi: "hi-IN" };
