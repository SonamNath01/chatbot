import { getLLM } from "@/lib/ai/gemini";
import { listCinemas } from "@/lib/catalog";
import { isWithinWorkingHours } from "@/lib/bot/handoff";
import { ok, route } from "@/lib/http";
import { LANGUAGES } from "@/lib/i18n/languages";
import { liveLanguages } from "@/lib/i18n/status";
import { getBotSettings } from "@/lib/settings";

/** Public widget settings: greeting, voice and hand-off switches, and whether the box office is open. */
export const GET = route(async () => {
  const [s, hours, cinemas, live] = await Promise.all([
    getBotSettings(),
    isWithinWorkingHours(),
    listCinemas(),
    liveLanguages(),
  ]);
  return ok(
    {
      greeting: s.greeting,
      voiceEnabled: s.voiceEnabled,
      handoffEnabled: s.handoffEnabled,
      open: hours.open,
      workingHours: s.workingHours,
      ai: !!getLLM() && s.aiEnabled !== false,
      languages: LANGUAGES.filter((l) => live.has(l.code)).map((l) => ({
        code: l.code,
        native: l.native,
      })),
      boxOffice: cinemas.filter((c) => c.phone).map((c) => ({ name: c.name, phone: c.phone })),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
