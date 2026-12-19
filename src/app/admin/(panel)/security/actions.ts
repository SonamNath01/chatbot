"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, runAction } from "@/lib/admin/guard";
import { getThresholds, notifyStaff, sendDailyReport } from "@/lib/admin/ops";
import { encryptMaybe } from "@/lib/fieldcrypt";
import { getFraudLimits, getStaffSecurity, putFraudLimits, putSetting } from "@/lib/settings";
import { audit } from "@/lib/staff";

export async function setRequireTwoStep(on: boolean) {
  return runAction("security.write", async (actor) => {
    const before = await getStaffSecurity();
    const after = { requireTwoStep: z.boolean().parse(on) };
    await putSetting("staff_security", after, actor.userId);
    await audit(actor, "security.two_step_policy", "setting", "staff_security", before, after);
  });
}

const count = (max: number) => z.number().int().min(1, "At least 1.").max(max, `At most ${max}.`);
const Limits = z.object({
  maxSeatsPerBooking: count(20),
  limits: z.object({
    holdsPerHourPerIp: count(10_000),
    holdsPerHourPerSession: count(1_000),
    bookingsPerHourPerMobile: count(100),
    couponUsesPerMobilePer30Days: count(100),
  }),
});

export async function saveFraudLimits(input: z.input<typeof Limits>) {
  return runAction("security.write", async (actor) => {
    const v = Limits.parse(input);
    const before = await getFraudLimits();
    await putFraudLimits(v, actor.userId);
    await audit(actor, "security.fraud_limits", "setting", "booking", before, v);
  });
}

const Thresholds = z.object({
  errorsPer5Min: count(10_000),
  paymentFailuresPer15Min: count(10_000),
  complaintsPerHour: count(10_000),
  cooldownMinutes: z.number().int().min(5, "At least 5 minutes.").max(1440),
});

export async function saveThresholds(input: z.input<typeof Thresholds>) {
  return runAction("security.write", async (actor) => {
    const v = Thresholds.parse(input);
    const before = await getThresholds();
    await putSetting("alert_thresholds", v, actor.userId);
    await audit(actor, "security.alert_thresholds", "setting", "alert_thresholds", before, v);
  });
}

const Contact = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Add a name.").max(80),
  phone: z
    .string()
    .trim()
    .transform((p) => p.replace(/[\s-]/g, ""))
    .refine((p) => p === "" || /^\+?91?[6-9]\d{9}$/.test(p), "Use a 10-digit Indian mobile."),
  email: z.union([z.literal(""), z.email("That email doesn't look right.")]),
  anomalies: z.boolean(),
  dailyReport: z.boolean(),
  active: z.boolean(),
});

/** Phone and email are stored encrypted and never audit-logged. On edit, an empty field keeps the saved value. */
export async function saveContact(input: z.input<typeof Contact>) {
  return runAction("security.write", async (actor) => {
    const { id, phone, email, ...rest } = Contact.parse(input);
    if (!id && !phone && !email)
      throw new ActionError("Add a mobile or an email.", { phone: "Add a mobile or an email." });
    const values = {
      ...rest,
      ...(phone ? { phoneEnc: encryptMaybe(`+91${phone.slice(-10)}`) } : {}),
      ...(email ? { emailEnc: encryptMaybe(email.toLowerCase()) } : {}),
    };
    if (id) {
      const [row] = await db
        .update(schema.alertContacts)
        .set(values)
        .where(eq(schema.alertContacts.id, id))
        .returning({ id: schema.alertContacts.id });
      if (!row) throw new ActionError("That contact is gone.");
      await audit(actor, "alert_contact.update", "alert_contact", id, null, rest);
    } else {
      const [row] = await db.insert(schema.alertContacts).values(values).returning();
      await audit(actor, "alert_contact.create", "alert_contact", row.id, null, rest);
    }
  });
}

export async function deleteContact(id: string) {
  return runAction("security.write", async (actor) => {
    await db.delete(schema.alertContacts).where(eq(schema.alertContacts.id, z.uuid().parse(id)));
    await audit(actor, "alert_contact.delete", "alert_contact", id);
  });
}

export async function sendTestAlert() {
  return runAction("security.write", async (actor) => {
    const row = await notifyStaff(
      "anomalies",
      "test",
      "Test alert",
      `${actor.name} sent a test alert from Security. If you got this, on-call alerts reach you.`,
    );
    await audit(actor, "alert.test", "ops_alert", row.id);
    return row.delivered.length;
  });
}

export async function sendReportNow(dayKey: string) {
  return runAction("ops.read", async (actor) => {
    const day = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .parse(dayKey);
    const row = await sendDailyReport(day);
    await audit(actor, "report.send", "ops_alert", row.id, null, { day });
    return row.delivered.length;
  });
}
