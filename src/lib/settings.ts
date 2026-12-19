import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEFAULT_CANCELLATION_POLICY } from "@/lib/booking/cancellation";
import { visitorGreeting } from "@/lib/admin/experiments";
import type { BotSettings, CancellationPolicy } from "@/lib/types";

export const DEFAULT_BOT_SETTINGS: BotSettings = {
  greeting: {
    en: "Hi, I'm Maxi, Max Cinema's AI assistant. Tickets, showtimes, seats, refunds: ask away.",
    hi: "नमस्ते! मैं मैक्सी हूँ, मैक्स सिनेमा का AI असिस्टेंट। टिकट, शो टाइम, सीटें या रिफंड — कुछ भी पूछिए।",
    gu: "નમસ્તે! હું મેક્સી છું, મેક્સ સિનેમાનો AI આસિસ્ટન્ટ. ટિકિટ, શો ટાઇમ, સીટ કે રિફંડ — કંઈ પણ પૂછો.",
  },
  workingHours: { open: "09:00", close: "23:00", days: [0, 1, 2, 3, 4, 5, 6] },
  voiceEnabled: true,
  handoffEnabled: true,
  tokenBudget: 60000,
  aiEnabled: true,
};

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, key) });
  return row ? ({ ...fallback, ...(row.value as object) } as T) : fallback;
}

export const getCancellationPolicy = () =>
  getSetting<CancellationPolicy>("cancellation_policy", DEFAULT_CANCELLATION_POLICY);
/** The stored settings, for the admin editor. */
export const getBaseBotSettings = () => getSetting<BotSettings>("bot", DEFAULT_BOT_SETTINGS);

/**
 * What the assistant runs with. The AI kill switch zeroes the token budget, which keeps the engine
 * in guided mode, and a running greeting A/B test swaps in this visitor's variant.
 */
export async function getBotSettings(): Promise<BotSettings> {
  const [s, greeting] = await Promise.all([getBaseBotSettings(), visitorGreeting()]);
  return {
    ...s,
    ...(s.aiEnabled === false ? { tokenBudget: 0 } : {}),
    ...(greeting ? { greeting } : {}),
  };
}

export interface StaffSecurity {
  requireTwoStep: boolean;
}

export const getStaffSecurity = () =>
  getSetting<StaffSecurity>("staff_security", {
    requireTwoStep: process.env.NODE_ENV === "production",
  });

/** Which languages each agent chats in, keyed by user id. Drives hand-off routing. */
export const getAgentLanguages = () =>
  getSetting<Record<string, ("en" | "hi" | "gu")[]>>("agent_languages", {});

export async function putSetting(key: string, value: object, updatedBy?: string) {
  await db
    .insert(schema.settings)
    .values({ key, value: value as never, updatedBy })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: value as never, updatedBy } });
}
