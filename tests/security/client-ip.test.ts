import { afterEach, describe, expect, it, vi } from "vitest";

let incoming = new Headers();
vi.mock("next/headers", () => ({
  headers: async () => incoming,
  cookies: async () => ({ get: () => undefined }),
}));

const { clientIp } = await import("@/lib/http");

describe("clientIp", () => {
  afterEach(() => {
    delete process.env.VERCEL;
  });

  it("ignores client-supplied forwarding headers off Vercel", async () => {
    incoming = new Headers({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" });
    expect(await clientIp()).toBe("local");
  });

  it("uses Vercel's x-real-ip and never the spoofable x-forwarded-for chain", async () => {
    process.env.VERCEL = "1";
    incoming = new Headers({ "x-forwarded-for": "6.6.6.6, 9.9.9.9", "x-real-ip": "9.9.9.9" });
    expect(await clientIp()).toBe("9.9.9.9");
  });
});
