import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import {
  DEFAULT_THRESHOLDS,
  buildDailyReport,
  currentCounts,
  detectAnomalies,
  runMonitor,
} from "@/lib/admin/ops";
import { AI_LIMITS, spendAi } from "@/lib/ai/budget";
import { encryptField } from "@/lib/fieldcrypt";
import { fail } from "@/lib/http";
import { resetFixtures } from "../helpers/fixtures";

beforeEach(async () => {
  await resetFixtures();
  await db.execute(sql`truncate table error_log, ops_alerts, alert_contacts`);
});

describe("anomaly detection", () => {
  it("flags only the counts at or over their threshold", () => {
    const t = DEFAULT_THRESHOLDS;
    expect(detectAnomalies({ errors: 0, paymentFailures: 0, complaints: 0 }, t)).toEqual([]);
    const kinds = detectAnomalies(
      { errors: t.errorsPer5Min, paymentFailures: 1, complaints: t.complaintsPerHour + 3 },
      t,
    ).map((a) => a.kind);
    expect(kinds).toEqual(["errors", "complaints"]);
    expect(
      detectAnomalies({ errors: 0, paymentFailures: 0, complaints: 0, failedRefunds: 2 }, t).map(
        (a) => a.kind,
      ),
    ).toEqual(["failedRefunds"]);
  });
});

describe("monitor", () => {
  it("logs 500s, alerts on-call once, then waits out the cooldown", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    await db.insert(schema.alertContacts).values({
      name: "On call",
      phoneEnc: encryptField("+919876543210"),
      dailyReport: false,
    });
    for (let i = 0; i < DEFAULT_THRESHOLDS.errorsPer5Min; i++) fail(new Error(`boom ${i}`));
    await new Promise((r) => setTimeout(r, 200));
    const logged = await db.select().from(schema.errorLog);
    expect(logged.length).toBe(DEFAULT_THRESHOLDS.errorsPer5Min);

    const first = await runMonitor();
    expect(first.sent).toEqual(["errors"]);
    const [alert] = await db.select().from(schema.opsAlerts);
    expect(alert.delivered).toEqual([{ to: "…3210", via: "log", ok: true }]);
    expect(JSON.stringify(alert)).not.toContain("9876543210");

    expect((await runMonitor()).sent).toEqual([]);
    vi.restoreAllMocks();
  });
});

describe("client errors", () => {
  it("never count toward the server error alert", async () => {
    await db.insert(schema.errorLog).values(
      Array.from({ length: DEFAULT_THRESHOLDS.errorsPer5Min }, (_, i) => ({
        source: "client",
        message: `x${i}`,
      })),
    );
    expect((await currentCounts()).errors).toBe(0);
  });
});

describe("daily report", () => {
  it("fits one short WhatsApp message", async () => {
    const r = await buildDailyReport();
    expect(r.text.split("\n")).toHaveLength(6);
    expect(r.text).toMatch(/^Max Cinema · /);
    expect(r.text.length).toBeLessThan(600);
  });
});

describe("AI token cap alert", () => {
  it("alerts on-call once per budget day when the site-wide cap is hit", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    await db.insert(schema.alertContacts).values({
      name: "On call",
      emailEnc: encryptField("oncall@maxcinema.in"),
      dailyReport: false,
    });
    expect(
      detectAnomalies(
        { errors: 0, paymentFailures: 0, complaints: 0, aiTokens: 10 },
        DEFAULT_THRESHOLDS,
      ),
    ).toEqual([]);
    await spendAi("s1", AI_LIMITS.dailyTokens);
    const first = await runMonitor();
    expect(first.sent).toEqual(["aiTokens"]);
    const [alert] = await db.select().from(schema.opsAlerts);
    expect(alert.title).toMatch(/AI token cap/);
    expect(alert.delivered).toEqual([{ to: "o…@maxcinema.in", via: "log", ok: true }]);
    expect((await runMonitor(new Date(Date.now() + 60 * 60_000))).sent).toEqual([]);
    vi.restoreAllMocks();
  });
});
