import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { POST } from "@/app/api/booking-otp/verify/route";
import { auth, capCodeGuessesPerDay } from "@/lib/auth";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": "otp-day-sid" }),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));

const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const json = (url: string, body: unknown) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, "x-forwarded-for": "10.7.0.1" },
    body: JSON.stringify(body),
  });

describe("daily code-guess budget", () => {
  beforeEach(async () => {
    await db.execute(sql`delete from rate_limits`);
  });

  it("is shared by the booking code and the sign-in code for one mobile", async () => {
    const first = await POST(
      json(`${base}/api/booking-otp/verify`, { phone: "9876500777", code: "123456" }),
    );
    expect(first.status).not.toBe(429);
    for (let i = 0; i < 29; i++) await capCodeGuessesPerDay("+919876500777");
    const booking = await POST(
      json(`${base}/api/booking-otp/verify`, { phone: "9876500777", code: "123456" }),
    );
    expect(booking.status).toBe(429);
    const signIn = await auth.handler(
      json(`${base}/api/auth/phone-number/verify`, {
        phoneNumber: "+919876500777",
        code: "123456",
      }),
    );
    expect(signIn.status).toBe(429);
    const other = await auth.handler(
      json(`${base}/api/auth/phone-number/verify`, {
        phoneNumber: "+919876500778",
        code: "123456",
      }),
    );
    expect(other.status).not.toBe(429);
  });
});
