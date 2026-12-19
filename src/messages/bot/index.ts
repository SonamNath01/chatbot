import type { Language } from "@/lib/types";
import en, { type BotMessages } from "./en";
import gu from "./gu";
import gujlish from "./gujlish";
import hi from "./hi";
import hinglish from "./hinglish";

const ALL: Record<Language, BotMessages> = { en, hi, gu, hinglish, gujlish };

/** Bot templates are small and needed synchronously on the server, so they're bundled together. */
export const botMessages = (l: Language): BotMessages => ALL[l] ?? en;
export type { BotMessages };
