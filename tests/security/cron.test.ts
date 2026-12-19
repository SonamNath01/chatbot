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
