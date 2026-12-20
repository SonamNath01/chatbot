import { describe, expect, it } from "vitest";
import config from "../../next.config";

describe("security headers", () => {
  it("are sent on every route", async () => {
    const rules = await config.headers!();
    const all = rules.find((r) => r.source.startsWith("/:path"));
    const h = Object.fromEntries(all!.headers.map((x) => [x.key.toLowerCase(), x.value]));
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("microphone=(self)");
    const csp = h["content-security-policy"];
    for (const d of [
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "https://*.razorpay.com",
      "img-src 'self' data: blob: https://*.razorpay.com https://image.tmdb.org",
      "frame-src https://*.razorpay.com https://www.youtube-nocookie.com",
    ])
      expect(csp).toContain(d);
    expect(csp).not.toMatch(/script-src[^;]*(tmdb|youtube)/);
    expect(config.poweredByHeader).toBe(false);
  });

  it("let only the chat embed be framed", async () => {
    const rules = await config.headers!();
    const embed = rules.find((r) => r.source === "/embed/:path*")!;
    const h = Object.fromEntries(embed.headers.map((x) => [x.key.toLowerCase(), x.value]));
    expect(h["x-frame-options"]).toBeUndefined();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'self'");
    const page = new RegExp(
      `^${rules.find((r) => r.source.startsWith("/:path"))!.source.slice(7, -1)}$`,
    );
    expect(page.test("en/book/x")).toBe(true);
    expect(page.test("embed/chat")).toBe(false);
  });
});
