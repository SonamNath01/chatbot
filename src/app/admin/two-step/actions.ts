"use server";
import { and, eq, lt } from "drizzle-orm";
import QRCode from "qrcode";
import { z } from "zod";
import { db, schema } from "@/db";
import type { ActionResult } from "@/lib/admin/guard";
import { newTotpSecret, otpauthUri, verifyTotp } from "@/lib/admin/totp";
import { decryptField, encryptField } from "@/lib/fieldcrypt";
import { HttpError, rateLimit } from "@/lib/http";
import { getStaffSecurity } from "@/lib/settings";
import { audit, getStaffGate } from "@/lib/staff";

const Code = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code.");

export async function startEnrol(): Promise<ActionResult<{ secret: string; qr: string }>> {
  const gate = await getStaffGate();
  if (!gate) return { ok: false, error: "Your session has ended. Sign in again." };
  const row = await db.query.staffTwoStep.findFirst({
    where: eq(schema.staffTwoStep.userId, gate.staff.userId),
  });
  if (row?.enabledAt) return { ok: false, error: "Two-step sign-in is already on." };
  const secret = newTotpSecret();
  await db
    .insert(schema.staffTwoStep)
    .values({ userId: gate.staff.userId, secretEnc: encryptField(secret) })
    .onConflictDoUpdate({
      target: schema.staffTwoStep.userId,
      set: { secretEnc: encryptField(secret), lastStep: 0 },
    });
  const qr = await QRCode.toString(otpauthUri(secret, gate.staff.email), {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
  });
  return {
    ok: true,
    data: { secret, qr: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}` },
  };
}

/** Confirms enrolment or passes the second step for this session. */
export async function submitCode(input: string): Promise<ActionResult> {
  const gate = await getStaffGate();
  if (!gate) return { ok: false, error: "Your session has ended. Sign in again." };
  const parsed = Code.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    await rateLimit("two-step", 6, 300, gate.staff.userId);
  } catch (e) {
    if (e instanceof HttpError) return { ok: false, error: "Too many tries. Wait five minutes." };
    throw e;
  }
  try {
    await rateLimit("two-step-day", 20, 86400, gate.staff.userId);
  } catch (e) {
    if (e instanceof HttpError)
      return {
        ok: false,
        error: "Too many tries today. Try again tomorrow.",
      };
    throw e;
  }
  const row = await db.query.staffTwoStep.findFirst({
    where: eq(schema.staffTwoStep.userId, gate.staff.userId),
  });
  if (!row) return { ok: false, error: "Set up two-step sign-in first." };
  const step = verifyTotp(decryptField(row.secretEnc), parsed.data, row.lastStep);
  if (step === null) {
    await audit(gate.staff, "two_step.fail", "staff", gate.staff.userId);
    return {
      ok: false,
      error: "That code didn't match. Check the time on your phone and try the newest code.",
    };
  }
  const enabling = !row.enabledAt;
  const [used] = await db
    .update(schema.staffTwoStep)
    .set({ lastStep: step, ...(enabling ? { enabledAt: new Date() } : {}) })
    .where(
      and(
        eq(schema.staffTwoStep.userId, gate.staff.userId),
        lt(schema.staffTwoStep.lastStep, step),
      ),
    )
    .returning({ userId: schema.staffTwoStep.userId });
  if (!used) return { ok: false, error: "That code was just used. Wait for the next one." };
  await db
    .insert(schema.staffTwoStepSessions)
    .values({ sessionId: gate.sessionId })
    .onConflictDoNothing();
  await audit(
    gate.staff,
    enabling ? "two_step.enable" : "two_step.verify",
    "staff",
    gate.staff.userId,
  );
  return { ok: true };
}

export async function turnOffTwoStep(input: string): Promise<ActionResult> {
  const gate = await getStaffGate();
  if (!gate || gate.step !== "ok")
    return { ok: false, error: "Your session has ended. Sign in again." };
  if ((await getStaffSecurity()).requireTwoStep)
    return { ok: false, error: "Two-step sign-in is required for all staff." };
  try {
    await rateLimit("two-step", 6, 300, gate.staff.userId);
  } catch (e) {
    if (e instanceof HttpError) return { ok: false, error: "Too many tries. Wait five minutes." };
    throw e;
  }
  const row = await db.query.staffTwoStep.findFirst({
    where: eq(schema.staffTwoStep.userId, gate.staff.userId),
  });
  const parsed = Code.safeParse(input);
  if (
    !row ||
    !parsed.success ||
    verifyTotp(decryptField(row.secretEnc), parsed.data, row.lastStep) === null
  )
    return { ok: false, error: "Enter a current code to turn it off." };
  await db.delete(schema.staffTwoStep).where(eq(schema.staffTwoStep.userId, gate.staff.userId));
  await audit(gate.staff, "two_step.disable", "staff", gate.staff.userId);
  return { ok: true };
}
