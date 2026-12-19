import { getLLM } from "@/lib/ai/gemini";
import { listCinemas } from "@/lib/catalog";
import { isWithinWorkingHours } from "@/lib/bot/handoff";
import { ok, route } from "@/lib/http";
import { getBotSettings } from "@/lib/settings";

/** Public widget settings: greeting, voice and hand-off switches, and whether the box office is open. */
export const GET = route(async () => {
  const [s, hours, cinemas] = await Promise.all([
    getBotSettings(),
    isWithinWorkingHours(),
    listCinemas(),
  ]);
  return ok(
    {
      greeting: s.greeting,
      voiceEnabled: s.voiceEnabled,
      handoffEnabled: s.handoffEnabled,
      open: hours.open,
      workingHours: s.workingHours,
      ai: !!getLLM() && s.aiEnabled !== false,
      boxOffice: cinemas.filter((c) => c.phone).map((c) => ({ name: c.name, phone: c.phone })),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
