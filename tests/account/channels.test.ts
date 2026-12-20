import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRbm } from "@/lib/account/channels";
import { signSha256, verifySha256 } from "@/lib/account/signature";

describe("webhook signatures", () => {
  const raw = JSON.stringify({ showId: "x", status: "cancelled" });
  it("accepts a matching sha256 header and rejects anything else", () => {
    expect(verifySha256(raw, signSha256(raw, "s3"), "s3")).toBe(true);
    expect(verifySha256(raw, signSha256(raw, "other"), "s3")).toBe(false);
    expect(verifySha256(raw + " ", signSha256(raw, "s3"), "s3")).toBe(false);
    expect(verifySha256(raw, signSha256(raw, "s3"), undefined)).toBe(false);
    expect(verifySha256(raw, null, "s3")).toBe(false);
  });
  it("checks RBM's base64 sha512 signature", () => {
    const sig = createHmac("sha512", "tok").update(raw).digest("base64");
    expect(verifyRbm(raw, sig, "tok")).toBe(true);
    expect(verifyRbm(raw, sig, "nope")).toBe(false);
  });
});
