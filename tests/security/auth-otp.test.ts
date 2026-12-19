import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { auth } from "@/lib/auth";

const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
let ip = 0;
const call = (path: string, body: unknown) =>
  auth.handler(
    new Request(`${base}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: base,
        "x-forwarded-for": `10.9.0.${++ip}`,
      },
      body: JSON.stringify(body),
    }),
  );

describe("OTP brute force", () => {
  beforeEach(async () => {
    await db.execute(sql`delete from rate_limits where key like 'auth-%'`);
  });

  it("caps OTP sends per address even when every request comes from a new IP", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push(
        (
          await call("/email-otp/send-verification-otp", {
            email: "Victim@Example.com",
            type: "sign-in",
          })
        ).status,
      );
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("caps OTP guesses per phone number", async () => {
    let last = 0;
    for (let i = 0; i < 11; i++)
      last = (
        await call("/phone-number/verify", {
          phoneNumber: "+919876543210",
          code: String(100000 + i),
        })
      ).status;
    expect(last).toBe(429);
  });

  it("caps password guesses per staff email", async () => {
    let last = 0;
    for (let i = 0; i < 11; i++)
      last = (
        await call("/sign-in/email", {
          email: "admin@interval.test",
          password: `wrong-password-${i}`,
        })
      ).status;
    expect(last).toBe(429);
  });
});
