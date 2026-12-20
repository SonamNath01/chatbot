"use server";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/admin/guard";
import { runChecklist } from "@/lib/i18n/checklist";
import { LANGUAGES, LIVE_BY_DEFAULT, type LangCode } from "@/lib/i18n/languages";
import { getLanguageStates, LANGUAGE_SETTINGS_KEY, type LanguageState } from "@/lib/i18n/status";
import { getSetting, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

const Code = z.enum(LANGUAGES.map((l) => l.code) as [LangCode, ...LangCode[]]);

async function update(
  code: LangCode,
  actor: { userId: string },
  fn: (s: LanguageState) => LanguageState,
) {
  const states = await getLanguageStates();
  const next = fn(states[code]);
  await putSetting(LANGUAGE_SETTINGS_KEY, { ...states, [code]: next }, actor.userId);
  return { before: states[code], after: next };
}

export async function reviewGlossary(code: string) {
  return runAction("bot.write", async (actor) => {
    const c = Code.parse(code);
    const r = await update(c, actor, (s) => ({
      ...s,
      glossaryReviewed: { by: actor.name, at: new Date().toISOString() },
    }));
    await audit(actor, "language.glossary", "language", c, r.before, r.after);
  });
}

export async function runLanguageTests(code: string) {
  return runAction("bot.write", async (actor) => {
    const c = Code.parse(code);
    const run = runChecklist(c);
    const r = await update(c, actor, (s) => ({
      ...s,
      testRun: { at: new Date().toISOString(), ...run },
    }));
    await audit(actor, "language.tests", "language", c, r.before, r.after);
    return run;
  });
}

const SignOff = z.object({
  code: Code,
  reviewer: z.string().trim().min(3, "Write the native reviewer's full name.").max(80),
  note: z.string().trim().max(400).optional(),
});

/** A language goes live only with a reviewed glossary, a passing test run and a named native reviewer. */
export async function signOffLanguage(input: z.input<typeof SignOff>) {
  return runAction("bot.write", async (actor) => {
    const v = SignOff.parse(input);
    const s = (await getLanguageStates())[v.code];
    if (!s.glossaryReviewed) throw new ActionError("Review the glossary first.");
    if (!s.testRun) throw new ActionError("Run the 100 test questions first.");
    if (s.testRun.detected / s.testRun.total < 0.85)
      throw new ActionError(
        "Fewer than 85% of test questions were recognised as this language. Fix the lexicon first.",
      );
    const r = await update(v.code, actor, (x) => ({
      ...x,
      status: "live",
      signOff: { reviewer: v.reviewer, note: v.note, by: actor.name, at: new Date().toISOString() },
    }));
    await audit(actor, "language.live", "language", v.code, r.before, r.after);
  });
}

export async function returnToDraft(code: string) {
  return runAction("bot.write", async (actor) => {
    const c = Code.parse(code);
    if (LIVE_BY_DEFAULT.includes(c))
      throw new ActionError("English, Hindi and Gujarati always stay live.");
    const r = await update(c, actor, (s) => ({ ...s, status: "draft", signOff: undefined }));
    await audit(actor, "language.draft", "language", c, r.before, r.after);
  });
}

const Isl = z.object({
  faqId: z.uuid(),
  url: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(400)]),
});

export async function saveIslVideo(input: z.input<typeof Isl>) {
  return runAction("bot.write", async (actor) => {
    const v = Isl.parse(input);
    const before = await getSetting<Record<string, string>>("faq_isl", {});
    const after = { ...before };
    if (v.url) after[v.faqId] = v.url;
    else delete after[v.faqId];
    await putSetting("faq_isl", after, actor.userId);
    await audit(actor, "faq.isl", "faq", v.faqId, before[v.faqId] ?? null, v.url || null);
  });
}
