import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { LANGUAGES, LIVE_BY_DEFAULT, rootOf, type ChatLang, type LangCode } from "./languages";

export interface LanguageState {
  status: "draft" | "live";
  glossaryReviewed?: { by: string; at: string };
  testRun?: { at: string; total: number; passed: number; detected: number };
  signOff?: { reviewer: string; by: string; at: string; note?: string };
}

export const LANGUAGE_SETTINGS_KEY = "languages";

export async function getLanguageStates(): Promise<Record<LangCode, LanguageState>> {
  const row = await db.query.settings.findFirst({
    where: eq(schema.settings.key, LANGUAGE_SETTINGS_KEY),
  });
  const saved = (row?.value ?? {}) as Partial<Record<LangCode, LanguageState>>;
  return Object.fromEntries(
    LANGUAGES.map((l) => [
      l.code,
      { status: LIVE_BY_DEFAULT.includes(l.code) ? "live" : "draft", ...saved[l.code] },
    ]),
  ) as Record<LangCode, LanguageState>;
}

/** Languages customers may pick in the chat menu and get replies in. */
export async function liveLanguages(): Promise<Set<LangCode>> {
  const states = await getLanguageStates();
  return new Set((Object.keys(states) as LangCode[]).filter((c) => states[c].status === "live"));
}

/** A draft language is answered in English until a native reviewer signs it off. */
export const gateLanguage = (lang: ChatLang, live: Set<LangCode>): ChatLang =>
  live.has(rootOf(lang)) ? lang : "en";
