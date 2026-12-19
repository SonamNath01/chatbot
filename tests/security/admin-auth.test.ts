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

describe("inbox streams", () => {
  it("refuse customers, analysts and anonymous callers", async () => {
    await resetFixtures();
    await clearStaffUsers();
    const inbox = await import("@/app/api/admin/inbox/stream/route");
    const conv = await import("@/app/api/admin/inbox/[id]/stream/route");
    const otp = await emailOtp("customer@staff.test");
    const customer = cookieOf(
      await authCall("/sign-in/email-otp", { email: "customer@staff.test", otp }),
    );
    const analyst = (await signInAs("analyst"))!.cookie;
    const id = crypto.randomUUID();
    for (const [cookie, status] of [
      ["", 401],
      [customer, 401],
      [analyst, 403],
    ] as const) {
      const req = () => new Request("http://localhost/x", { headers: { cookie } });
      expect((await inbox.GET(req(), {})).status).toBe(status);
      expect((await conv.GET(req(), { params: Promise.resolve({ id }) })).status).toBe(status);
    }
  });
});
