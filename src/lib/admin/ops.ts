import "server-only";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import { Resend } from "resend";
import { db, schema } from "@/db";
import { AI_LIMITS, aiTokensToday } from "@/lib/ai/budget";
import { decryptMaybe } from "@/lib/fieldcrypt";
import { formatINR } from "@/lib/money";
import { getSetting } from "@/lib/settings";
import { addDaysKey, fmtIST, fromIST, istDateKey } from "@/lib/time";
import { sendMessage, waConfigured } from "@/lib/whatsapp/client";
import { envelope, type WAMessage } from "@/lib/whatsapp/payloads";
import { getDashboard } from "./analytics";

export interface AlertThresholds {
  errorsPer5Min: number;
  paymentFailuresPer15Min: number;
  complaintsPerHour: number;
  cooldownMinutes: number;
}

export const DEFAULT_THRESHOLDS: AlertThresholds = {
  errorsPer5Min: 10,
  paymentFailuresPer15Min: 5,
  complaintsPerHour: 5,
  cooldownMinutes: 30,
};

export const getThresholds = () =>
  getSetting<AlertThresholds>("alert_thresholds", DEFAULT_THRESHOLDS);

export interface Counts {
  errors: number;
  paymentFailures: number;
  complaints: number;
  /** Refunds still failed after the automatic retries: money owed to a customer. */
  failedRefunds?: number;
  aiTokens?: number;
}

export type Anomaly = { kind: keyof Counts; title: string; body: string };

/** Pure: which counts are over their threshold. */
export function detectAnomalies(c: Counts, t: AlertThresholds): Anomaly[] {
  const out: Anomaly[] = [];
  if (c.errors >= t.errorsPer5Min)
    out.push({
      kind: "errors",
      title: "Server errors are up",
      body: `${c.errors} server errors in the last 5 minutes (alert at ${t.errorsPer5Min}). Check Security > Error log.`,
    });
  if (c.paymentFailures >= t.paymentFailuresPer15Min)
    out.push({
      kind: "paymentFailures",
      title: "Payments are failing",
      body: `${c.paymentFailures} failed payments in the last 15 minutes (alert at ${t.paymentFailuresPer15Min}). Check the gateway dashboard.`,
    });
  if (c.complaints >= t.complaintsPerHour)
    out.push({
      kind: "complaints",
      title: "Complaints are up",
      body: `${c.complaints} refund disputes and complaints in the last hour (alert at ${t.complaintsPerHour}). Open the inbox.`,
    });
  if (c.failedRefunds)
    out.push({
      kind: "failedRefunds",
      title: "Refunds are stuck",
      body: `${c.failedRefunds} refunds failed at the gateway. Retry them from the booking page or refund by hand.`,
    });
  if ((c.aiTokens ?? 0) >= AI_LIMITS.dailyTokens)
    out.push({
      kind: "aiTokens",
      title: "Maxi hit the daily AI token cap",
      body: `${c.aiTokens} tokens used today (cap ${AI_LIMITS.dailyTokens}). Maxi now answers in guided mode until the budget resets at 05:30 IST. Check Insights for unusual traffic.`,
    });
  return out;
}

export async function currentCounts(now = new Date()): Promise<Counts> {
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  const [[e], [p], [h], ai] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.errorLog)
      .where(and(gt(schema.errorLog.createdAt, ago(5)), ne(schema.errorLog.source, "client"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.payments)
      .where(and(eq(schema.payments.status, "failed"), gt(schema.payments.updatedAt, ago(15)))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.handoffs)
      .where(
        and(
          eq(schema.handoffs.trigger, "refund_dispute"),
          gt(schema.handoffs.requestedAt, ago(60)),
        ),
      ),
    aiTokensToday(),
  ]);
  const [r] = await db.execute<{ n: number }>(sql`
    select (select count(*) from refunds where status = 'failed')
      + (select count(*) from booking_changes where refund_status = 'failed')
      + (select count(*) from stray_captures where status = 'failed') as n`);
  return {
    errors: e.n,
    paymentFailures: p.n,
    complaints: h.n,
    failedRefunds: Number(r?.n ?? 0),
    aiTokens: ai.tokens,
  };
}

const opsTemplate = (text: string): WAMessage => ({
  type: "template",
  template: {
    name: "ops_update",
    language: { code: "en" },
    components: [{ type: "body", parameters: [{ type: "text", text: text.slice(0, 1000) }] }],
  },
});

const maskTo = (v: string) => (v.includes("@") ? `${v[0]}…@${v.split("@")[1]}` : `…${v.slice(-4)}`);

/** Sends to every active contact who wants this kind of message, then records what went where. */
export async function notifyStaff(
  audience: "anomalies" | "dailyReport",
  kind: string,
  title: string,
  body: string,
) {
  const contacts = await db.query.alertContacts.findMany({
    where: and(eq(schema.alertContacts.active, true), eq(schema.alertContacts[audience], true)),
  });
  const delivered: { to: string; via: string; ok: boolean }[] = [];
  const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
  for (const c of contacts) {
    const phone = decryptMaybe(c.phoneEnc);
    const email = decryptMaybe(c.emailEnc);
    if (phone && waConfigured()) {
      const ok = await sendMessage(
        envelope(phone.replace(/\D/g, ""), opsTemplate(`${title}\n${body}`)),
      )
        .then(() => true)
        .catch(() => false);
      delivered.push({ to: maskTo(phone), via: "whatsapp", ok });
    }
    if (email && resend) {
      const { error } = await resend.emails.send({
        from: process.env.EMAIL_FROM ?? "Max Cinema <tickets@maxcinema.in>",
        to: email,
        subject: `Max Cinema: ${title}`,
        text: body,
      });
      delivered.push({ to: maskTo(email), via: "email", ok: !error });
    }
    const to = phone ?? email;
    if (to && !(phone && waConfigured()) && !(email && resend))
      delivered.push({ to: maskTo(to), via: "log", ok: true });
  }
  if (process.env.NODE_ENV !== "production") console.info(`[ops ${kind}] ${title}`);
  const [row] = await db
    .insert(schema.opsAlerts)
    .values({ kind, title, body, delivered })
    .returning();
  return row;
}

/** Runs from the 5-minute cron. Each kind alerts at most once per cooldown; the AI cap once per budget day. */
export async function runMonitor(now = new Date()) {
  const [counts, t] = await Promise.all([currentCounts(now), getThresholds()]);
  const sent: string[] = [];
  for (const a of detectAnomalies(counts, t)) {
    const recent = await db.query.opsAlerts.findFirst({
      where: and(
        eq(schema.opsAlerts.kind, a.kind),
        gt(
          schema.opsAlerts.createdAt,
          a.kind === "aiTokens"
            ? (await aiTokensToday()).since
            : new Date(now.getTime() - t.cooldownMinutes * 60_000),
        ),
      ),
    });
    if (recent) continue;
    await notifyStaff("anomalies", a.kind, a.title, a.body);
    sent.push(a.kind);
  }
  return { counts, sent };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const change = (now: number, before: number) =>
  before ? ` (${now >= before ? "+" : ""}${Math.round(((now - before) / before) * 100)}%)` : "";

/** The manager's morning summary of one IST day, short enough for one WhatsApp message. */
export async function buildDailyReport(dayKey = addDaysKey(istDateKey(), -1)) {
  const d = await getDashboard({
    fromKey: dayKey,
    toKey: dayKey,
    from: fromIST(dayKey),
    to: fromIST(addDaysKey(dayKey, 1)),
    cinemaId: null,
    days: 1,
  });
  const [failures] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.payments)
    .where(
      sql`${schema.payments.status} = 'failed' and ${schema.payments.updatedAt} >= ${fromIST(dayKey).toISOString()}::timestamptz and ${schema.payments.updatedAt} < ${fromIST(addDaysKey(dayKey, 1)).toISOString()}::timestamptz`,
    );
  const s = d.sales.current;
  const p = d.sales.previous;
  const top = d.films[0];
  const lines = [
    `Max Cinema · ${fmtIST(fromIST(dayKey, "12:00"), "EEE d MMM")}`,
    `Takings ${formatINR(s.grossPaise, { whole: true })}${change(s.grossPaise, p.grossPaise)} · ${s.tickets} tickets · ${s.orders} orders`,
    `Refunds ${formatINR(s.refundsPaise, { whole: true })} · ${d.cancellations.cancelled} cancelled`,
    `Maxi: ${d.bot.conversations} chats, ${pct(d.bot.conversion)} booked, ${d.bot.handoffs.count} hand-offs`,
    top
      ? `Top film: ${top.title} (${formatINR(top.grossPaise, { whole: true })})`
      : "No film sales",
    `Payment failures: ${failures.n}`,
  ];
  return { dayKey, title: `Daily report ${dayKey}`, text: lines.join("\n") };
}

export async function sendDailyReport(dayKey?: string) {
  const r = await buildDailyReport(dayKey);
  return notifyStaff("dailyReport", "daily_report", r.title, r.text);
}

/** Days each log table keeps rows. Analytics keeps a year plus a month for year-on-year reports. */
export const RETENTION_DAYS = { error_log: 90, analytics_events: 400, notifications: 180 } as const;

export async function pruneOldRows() {
  const out: Record<string, number> = {};
  for (const [table, days] of Object.entries(RETENTION_DAYS)) {
    const rows = await db.execute(
      sql`delete from ${sql.identifier(table)} where created_at < now() - make_interval(days => ${days})`,
    );
    out[table] = (rows as unknown as { count?: number }).count ?? 0;
  }
  return out;
}
