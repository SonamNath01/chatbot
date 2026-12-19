import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { solveChallenge } from "@/lib/pow-client";
import { checkSolution, humanCheck, issueChallenge, leadingZeroBits } from "@/lib/pow";

describe("proof-of-work check", () => {
  it("counts leading zero bits", () => {
    expect(leadingZeroBits(Buffer.from([0, 0x0f, 0xff]))).toBe(12);
    expect(leadingZeroBits(Buffer.from([0x80]))).toBe(0);
  });

  it("accepts a solved challenge and rejects tampering and expiry", async () => {
    const c = issueChallenge(Date.now(), 8);
    const solved = await solveChallenge(c);
    expect(checkSolution(solved)).toBe(c.split(".")[0]);
    const [n, , b, mac, a] = solved.split(".");
    expect(checkSolution([n, String(Date.now() + 9e9), b, mac, a].join("."))).toBeNull();
    expect(checkSolution(solved, Date.now() + 6 * 60_000)).toBeNull();
    const wrong = `${c}.${Number(a) + 1}`;
    const ok = leadingZeroBits(createHash("sha256").update(wrong).digest()) >= 8;
    expect(checkSolution(wrong) !== null).toBe(ok);
  });

  it("lets the first requests through, then asks for proof and refuses replays", async () => {
    const prev = process.env.RATE_LIMIT_DISABLED;
    delete process.env.RATE_LIMIT_DISABLED;
    const ip = `test-${Math.random()}`;
    const path = "/api/auth/phone-number/send-otp";
    for (let i = 0; i < 4; i++) expect(await humanCheck(path, ip, null)).toBeNull();
    const blocked = await humanCheck(path, ip, null);
    expect(blocked?.error.code).toBe("CHALLENGE");
    const proof = await solveChallenge(blocked!.error.challenge);
    expect(await humanCheck(path, ip, proof)).toBeNull();
    expect((await humanCheck(path, ip, proof))?.error.code).toBe("CHALLENGE");
    expect(await humanCheck("/api/shows/x", ip, null)).toBeNull();
    if (prev !== undefined) process.env.RATE_LIMIT_DISABLED = prev;
  });
});
