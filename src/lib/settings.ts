import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEFAULT_CANCELLATION_POLICY } from "@/lib/booking/cancellation";
import { demoMode } from "@/lib/demo";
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
    requireTwoStep: process.env.NODE_ENV === "production" && !demoMode(),
  });

/** Which languages each agent chats in, keyed by user id. Drives hand-off routing. */
export const getAgentLanguages = () =>
  getSetting<Record<string, ("en" | "hi" | "gu")[]>>("agent_languages", {});

/** Abuse limits the booking engine reads from the `booking` settings row. */
export interface FraudLimits {
  maxSeatsPerBooking: number;
  limits: {
    holdsPerHourPerIp: number;
    holdsPerHourPerSession: number;
    bookingsPerHourPerMobile: number;
    couponUsesPerMobilePer30Days: number;
  };
}

export const DEFAULT_FRAUD_LIMITS: FraudLimits = {
  maxSeatsPerBooking: 10,
  limits: {
    holdsPerHourPerIp: 300,
    holdsPerHourPerSession: 120,
    bookingsPerHourPerMobile: 6,
    couponUsesPerMobilePer30Days: 6,
  },
};

const bookingRow = async () =>
  ((await db.query.settings.findFirst({ where: eq(schema.settings.key, "booking") }))?.value ??
    {}) as Partial<FraudLimits> & Record<string, unknown>;

export async function getFraudLimits(): Promise<FraudLimits> {
  const v = await bookingRow();
  return {
    maxSeatsPerBooking: v.maxSeatsPerBooking ?? DEFAULT_FRAUD_LIMITS.maxSeatsPerBooking,
    limits: { ...DEFAULT_FRAUD_LIMITS.limits, ...v.limits },
  };
}

/** Writes only the limit fields, keeping every other booking setting as stored. */
export async function putFraudLimits(f: FraudLimits, updatedBy?: string) {
  const v = await bookingRow();
  await putSetting("booking", { ...v, ...f, limits: { ...v.limits, ...f.limits } }, updatedBy);
}

/** Offer ids in the order admins dragged them; unlisted offers follow in their own order. */
export async function sortOffers<T extends { id: string }>(offers: T[]) {
  const { ids } = await getSetting<{ ids: string[] }>("offer_order", { ids: [] });
  const rank = new Map(ids.map((id, i) => [id, i]));
  return [...offers].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
}

export async function putSetting(key: string, value: object, updatedBy?: string) {
  await db
    .insert(schema.settings)
    .values({ key, value: value as never, updatedBy })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: value as never, updatedBy } });
}
