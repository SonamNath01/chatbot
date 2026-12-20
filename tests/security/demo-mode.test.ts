import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendBookingOtp, otpDeliverable } from "@/lib/booking/otp";
import { demoMode } from "@/lib/demo";
import { getStaffSecurity } from "@/lib/settings";

const prod = (extra: Record<string, string>) => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DEMO_MODE", "1");
  vi.stubEnv("WHATSAPP_TOKEN", "");
  for (const [k, v] of Object.entries(extra)) vi.stubEnv(k, v);
};

afterEach(() => vi.unstubAllEnvs());

describe("DEMO_MODE", () => {
  it("relaxes two-step and echoes codes on a keyless demo deploy", async () => {
    prod({});
    await db.delete(schema.settings).where(eq(schema.settings.key, "staff_security"));
    expect(demoMode()).toBe(true);
    expect(otpDeliverable()).toBe(true);
    expect((await getStaffSecurity()).requireTwoStep).toBe(false);
    expect((await sendBookingOtp("9876500001", "s".repeat(32))).devCode).toMatch(/^\d{6}$/);
  });

  it.each([
    ["RAZORPAY_KEY_ID", "rzp_live_x"],
    ["RAZORPAY_KEY_SECRET", "secret"],
    ["NEXT_PUBLIC_RAZORPAY_KEY_ID", "rzp_live_x"],
  ])("does nothing once %s is set", async (key, value) => {
    prod({ [key]: value });
    await db.delete(schema.settings).where(eq(schema.settings.key, "staff_security"));
    expect(demoMode()).toBe(false);
    expect(otpDeliverable()).toBe(false);
    expect((await getStaffSecurity()).requireTwoStep).toBe(true);
    await expect(sendBookingOtp("9876500002", "s".repeat(32))).rejects.toThrow(/can't send a code/);
  });
});
