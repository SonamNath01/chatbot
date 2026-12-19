import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStaff } from "@/lib/staff";
import { resetFixtures } from "../helpers/fixtures";
import { authCall, clearStaffUsers, cookieOf, signInAs } from "./admin-session";

async function emailOtp(email: string) {
  const spy = vi.spyOn(console, "info").mockImplementation(() => {});
  await authCall("/email-otp/send-verification-otp", { email, type: "sign-in" });
  const line = String(spy.mock.calls.at(-1)?.[0] ?? "");
  spy.mockRestore();
  return line.match(/(\d{6})$/)?.[1] ?? "";
}

describe("staff sign-in", () => {
  beforeEach(async () => {
    await resetFixtures();
    await clearStaffUsers();
  });

  it("refuses the customer email code for a staff account", async () => {
    const s = await signInAs("super_admin");
    const otp = await emailOtp(s!.email);
    expect(otp).toMatch(/^\d{6}$/);
    const res = await authCall("/sign-in/email-otp", { email: s!.email.toUpperCase(), otp });
    expect(res.status).toBe(400);
    expect(cookieOf(res)).not.toContain("session_token");
  });

  it("still lets customers sign in with an email code", async () => {
    const otp = await emailOtp("customer@staff.test");
    const res = await authCall("/sign-in/email-otp", { email: "customer@staff.test", otp });
    expect(res.status).toBe(200);
  });
});

describe("staff session", () => {
  it("ends admin access as soon as the staff member signs out", async () => {
    await resetFixtures();
    await clearStaffUsers();
    const s = await signInAs("super_admin");
    const h = new Headers({ cookie: s!.cookie });
    expect(await getStaff(h)).not.toBeNull();
    await authCall("/sign-out", {}, s!.cookie);
    expect(await getStaff(h)).toBeNull();
  });
});
