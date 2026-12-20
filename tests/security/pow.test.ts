import { statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { solveChallenge } from "@/lib/pow-client";
import { GUARDED, humanCheck } from "@/lib/pow";

const api = path.resolve(__dirname, "../../src/app/api");
const exists = (prefix: string) => {
  try {
    return statSync(path.join(api, prefix.replace(/^\/api\//, ""))).isDirectory();
  } catch {
    return false;
  }
};

describe("proof-of-work coverage", () => {
  it("guards the booking OTP sender, which sends paid WhatsApp messages", async () => {
    const prev = process.env.RATE_LIMIT_DISABLED;
    delete process.env.RATE_LIMIT_DISABLED;
    const ip = `test-${Math.random()}`;
    let blocked = null;
    for (let i = 0; i < 10 && !blocked; i++)
      blocked = await humanCheck("/api/booking-otp/send", ip, null);
    expect(blocked?.error.code).toBe("CHALLENGE");
    if (prev !== undefined) process.env.RATE_LIMIT_DISABLED = prev;
  });

  it("only lists routes that exist (Better Auth and unbuilt streams aside)", () => {
    const pending = ["/api/complaints", "/api/care"];
    for (const g of GUARDED)
      if (!pending.includes(g.prefix) && !g.prefix.startsWith("/api/auth/"))
        expect(exists(g.prefix), g.prefix).toBe(true);
  });

  it("refuses a replayed proof even after the counting window rolls over", async () => {
    const prev = process.env.RATE_LIMIT_DISABLED;
    delete process.env.RATE_LIMIT_DISABLED;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Math.ceil(Date.now() / 600_000) * 600_000 + 600_000 - 30_000);
    const ip = `test-${Math.random()}`;
    const p = "/api/booking-otp/send";
    let blocked = null;
    while (!blocked) blocked = await humanCheck(p, ip, null);
    const proof = await solveChallenge(blocked.error.challenge);
    expect(await humanCheck(p, ip, proof)).toBeNull();
    vi.setSystemTime(Date.now() + 60_000);
    for (let i = 0; i < 5; i++) await humanCheck(p, ip, null);
    expect((await humanCheck(p, ip, proof))?.error.code).toBe("CHALLENGE");
    vi.useRealTimers();
    if (prev !== undefined) process.env.RATE_LIMIT_DISABLED = prev;
  });
});
