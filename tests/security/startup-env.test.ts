import { afterEach, describe, expect, it } from "vitest";
import { register } from "@/instrumentation";

const env = process.env as Record<string, string | undefined>;
const KEYS = [
  "NODE_ENV",
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "TICKET_SIGNING_SECRET",
  "NEXT_PUBLIC_APP_URL",
  "CRON_SECRET",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
];
const saved = Object.fromEntries(KEYS.map((k) => [k, env[k]]));
const strong = "a".repeat(40);

function prod(extra: Record<string, string>) {
  for (const k of KEYS) delete env[k];
  Object.assign(env, {
    NODE_ENV: "production",
    DATABASE_URL: "postgres://x",
    BETTER_AUTH_SECRET: strong,
    TICKET_SIGNING_SECRET: strong,
    NEXT_PUBLIC_APP_URL: "https://maxcinema.in",
    ...extra,
  });
}

describe("production start-up check", () => {
  afterEach(() => {
    for (const k of KEYS) delete env[k];
    Object.assign(
      env,
      Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== undefined)),
    );
  });

  it("starts with the required secrets and no Razorpay", () => {
    prod({});
    expect(() => register()).not.toThrow();
  });

  it("refuses a placeholder cron secret", () => {
    prod({ CRON_SECRET: "change-me" });
    expect(() => register()).toThrow(/CRON_SECRET/);
  });

  it("refuses half-set Razorpay keys or keys without the webhook secret", () => {
    prod({ RAZORPAY_KEY_ID: "rzp_live_x" });
    expect(() => register()).toThrow(/RAZORPAY_KEY_SECRET/);
    prod({ RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s" });
    expect(() => register()).toThrow(/RAZORPAY_WEBHOOK_SECRET/);
    prod({ RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "w" });
    expect(() => register()).not.toThrow();
  });
});
