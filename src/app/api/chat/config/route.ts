import { getLLM } from "@/lib/ai/gemini";
import { isWithinWorkingHours } from "@/lib/bot/handoff";
import { ok, route } from "@/lib/http";
import { getBotSettings } from "@/lib/settings";

/** Public widget settings: greeting, voice and hand-off switches, and whether the box office is open. */
export const GET = route(async () => {
  const [s, hours] = await Promise.all([getBotSettings(), isWithinWorkingHours()]);
  return ok(
    {
      greeting: s.greeting,
      voiceEnabled: s.voiceEnabled,
      handoffEnabled: s.handoffEnabled,
      open: hours.open,
      workingHours: s.workingHours,
      ai: !!getLLM(),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
