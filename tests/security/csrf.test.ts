import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

const post = (path: string, headers: Record<string, string> = {}) =>
  proxy(
    new NextRequest(`http://localhost:3106${path}`, {
      method: "POST",
      headers: { host: "localhost:3106", ...headers },
    }),
  );

describe("proxy CSRF check", () => {
  afterEach(() => {
    delete process.env.VERCEL;
  });

  it("allows same-origin requests", async () => {
    expect((await post("/api/holds", { origin: "http://localhost:3106" })).status).not.toBe(403);
  });

  it.each([
    ["no Origin", {}],
    ["cross origin", { origin: "https://evil.example" }],
    ["Origin: null", { origin: "null" }],
    ["garbage Origin", { origin: "::::" }],
    [
      "spoofed x-forwarded-host",
      { origin: "https://evil.example", "x-forwarded-host": "evil.example" },
    ],
  ])("blocks %s", async (_, headers) => {
    expect((await post("/api/holds", headers)).status).toBe(403);
  });

  it("trusts x-forwarded-host only on Vercel", async () => {
    process.env.VERCEL = "1";
    const res = await post("/api/holds", {
      origin: "https://interval.example",
      "x-forwarded-host": "interval.example",
    });
    expect(res.status).not.toBe(403);
  });

  it.each([
    "/api/webhooks/razorpay",
    "/api/whatsapp/webhook",
    "/api/auth/sign-in/email",
    "/api/cron/maintenance",
  ])("exempts %s (verified by the route itself)", async (path) => {
    expect((await post(path, { origin: "https://evil.example" })).status).not.toBe(403);
  });

  it.each([
    "/api/whatsapp/webhooks-x",
    "/api/authx",
    "/api/whatsapp/simulate",
    "/api/webhooksx/holds",
  ])("does not exempt look-alike path %s", async (path) => {
    expect((await post(path, { origin: "https://evil.example" })).status).toBe(403);
  });
});

describe("proxy matcher", () => {
  it("runs on every API path, including ones that end like a static file", async () => {
    const { unstable_doesMiddlewareMatch } = await import("next/experimental/testing/server");
    const { config } = await import("@/proxy");
    for (const url of [
      "/api/holds",
      "/api/bookings/x.txt",
      "/api/chat/x.png",
      "/api/posters/a.svg",
    ])
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, url: "/media/a.png" })).toBe(false);
  });
});
