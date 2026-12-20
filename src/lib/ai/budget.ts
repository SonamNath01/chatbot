import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export const AI_LIMITS = { dailyTokens: 2_000_000, sessionDailyTokens: 150_000 };

const dayStart = () => new Date(Math.floor(Date.now() / 86400_000) * 86400_000);

async function spent(key: string) {
  const row = await db.query.rateLimits.findFirst({
    where: and(eq(schema.rateLimits.key, key), eq(schema.rateLimits.windowStart, dayStart())),
  });
  return row?.count ?? 0;
}

/** Unbounded-consumption cap: one session and the whole site each get a daily token allowance. */
export async function withinAiBudget(sessionId: string, limits = AI_LIMITS) {
  const [all, mine] = await Promise.all([spent("ai-tokens:all"), spent(`ai-tokens:${sessionId}`)]);
  return all < limits.dailyTokens && mine < limits.sessionDailyTokens;
}

/** Site-wide tokens spent today, and the start of that budget day. */
export const aiTokensToday = async () => ({
  tokens: await spent("ai-tokens:all"),
  since: dayStart(),
});

export async function spendAi(sessionId: string, tokens: number) {
  if (tokens <= 0) return;
  const at = dayStart().toISOString();
  for (const key of ["ai-tokens:all", `ai-tokens:${sessionId}`])
    await db.execute(sql`
      insert into rate_limits (key, window_start, count) values (${key}, ${at}, ${tokens})
      on conflict (key, window_start) do update set count = rate_limits.count + ${tokens}`);
}

/** Tokens spent outside chat turns (voice, judge, drafts): shown in AI cost and counted in the site-wide cap. Never throws. */
export async function recordAiUsage(kind: "stt" | "tts" | "judge" | "draft", tokens = 0) {
  if (tokens <= 0) return;
  await Promise.all([
    db.insert(schema.analyticsEvents).values({ name: "ai_usage", props: { kind, tokens } }),
    db.execute(sql`
      insert into rate_limits (key, window_start, count) values ('ai-tokens:all', ${dayStart().toISOString()}, ${tokens})
      on conflict (key, window_start) do update set count = rate_limits.count + ${tokens}`),
  ]).catch(() => {});
}
