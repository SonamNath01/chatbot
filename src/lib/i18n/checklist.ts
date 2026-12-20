import "server-only";
import { classifyIntent } from "@/lib/ai/intent";
import { detectChatLang } from "@/lib/bot/language";
import { languagePack, TEST_INTENTS } from "@/messages/bot";
import { romanisedOf, rootOf, type LangCode } from "./languages";

const FILLS = [
  { film: "Dune", city: "Ahmedabad", n: "2", code: "IV7K2P9Q" },
  { film: "Lalo", city: "Surat", n: "3", code: "IV4M8R2T" },
  { film: "Pushpa 3", city: "Vadodara", n: "4", code: "IV9X3C6W" },
  { film: "Avatar", city: "Rajkot", n: "1", code: "IV2H5J8L" },
  { film: "Chaal Jeevi Laiye", city: "Ahmedabad", n: "5", code: "IV6B1N4D" },
];

/** Romanised Urdu and Hinglish are written the same way; answering either in Hinglish is right. */
const SAME_WRITING: Record<string, string> = { "ur-Latn": "hinglish" };

export interface TestQuestion {
  text: string;
  style: "native" | "romanised";
  intent: (typeof TEST_INTENTS)[number];
  detected: string;
  routed: string;
  langOk: boolean;
  intentOk: boolean;
}

/** The 100 switch-on questions for a language: its 20 templates filled five ways, each run through detection and routing. */
export function testQuestions(code: LangCode): TestQuestion[] {
  const pack = languagePack(code);
  if (!pack) return [];
  return FILLS.flatMap((f) =>
    pack.testQuestions.slice(0, 20).map((tpl, i) => {
      const text = tpl.replace(/\{(\w+)\}/g, (_, k) => f[k as keyof typeof f] ?? "");
      const detected = detectChatLang(text).lang;
      const routed = classifyIntent(text).intent;
      return {
        text,
        style: "native" as const,
        intent: TEST_INTENTS[i],
        detected,
        routed,
        langOk: rootOf(detected) === code || (code === "en" && detected === "en"),
        intentOk: routed === TEST_INTENTS[i],
      };
    }),
  );
}

/** The romanised style's 20 templates, once each: checks that typing in English letters is recognised. */
export function romanisedQuestions(code: LangCode): TestQuestion[] {
  const r = romanisedOf(code);
  const pack = r ? languagePack(r) : undefined;
  if (!r || !pack) return [];
  return pack.testQuestions.slice(0, 20).map((tpl, i) => {
    const text = tpl.replace(/\{(\w+)\}/g, (_, k) => FILLS[0][k as keyof (typeof FILLS)[0]] ?? "");
    const detected = detectChatLang(text).lang;
    const routed = classifyIntent(text).intent;
    return {
      text,
      style: "romanised",
      intent: TEST_INTENTS[i],
      detected,
      routed,
      langOk: detected === r || SAME_WRITING[r] === detected,
      intentOk: routed === TEST_INTENTS[i],
    };
  });
}

export function runChecklist(code: LangCode) {
  const all = [...testQuestions(code), ...romanisedQuestions(code)];
  return {
    total: all.length,
    detected: all.filter((q) => q.langOk).length,
    passed: all.filter((q) => q.intentOk).length,
  };
}
