import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/cron/maintenance/route";

const env = process.env as Record<string, string | undefined>;
const call = (auth?: string) =>
  GET(
    new Request("http://localhost/api/cron/maintenance", {
      headers: auth ? { authorization: auth } : {},
    }),
  );

describe("cron endpoint", () => {
  const saved = { CRON_SECRET: env.CRON_SECRET, NODE_ENV: env.NODE_ENV };
  afterEach(() => Object.assign(env, saved));

  it("needs the bearer secret when one is set", async () => {
    env.CRON_SECRET = "cron-secret-123";
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("Bearer cron-secret-123")).status).toBe(200);
  });

  it("fails closed in production when the secret is missing", async () => {
    env.CRON_SECRET = "";
    env.NODE_ENV = "production";
    expect((await call()).status).toBe(401);
  });
});

describe("new cron endpoints", () => {
  const saved = { CRON_SECRET: env.CRON_SECRET, NODE_ENV: env.NODE_ENV };
  afterEach(() => Object.assign(env, saved));

  it("refuse callers without the secret, and fail closed in production", async () => {
    const routes = await Promise.all([
      import("@/app/api/cron/monitor/route"),
      import("@/app/api/cron/daily-report/route"),
      import("@/app/api/cron/brain/route"),
      import("@/app/api/cron/care/route"),
    ]);
    for (const { GET: get } of routes) {
      env.CRON_SECRET = "cron-secret-123";
      const req = (auth?: string) =>
        get(new Request("http://localhost/x", { headers: auth ? { authorization: auth } : {} }));
      expect((await req()).status).toBe(401);
      expect((await req("Bearer wrong")).status).toBe(401);
      env.CRON_SECRET = "";
      env.NODE_ENV = "production";
      expect((await req()).status).toBe(401);
      Object.assign(env, saved);
    }
  });
});
