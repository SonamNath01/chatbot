import { createCipheriv, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptField, encryptField } from "@/lib/fieldcrypt";

const key = () => Buffer.from(process.env.FIELD_ENCRYPTION_KEY!, "base64");

describe("field encryption", () => {
  it("uses a fresh 96-bit IV for every value", () => {
    const ivs = new Set(Array.from({ length: 200 }, () => encryptField("x").split(":")[1]));
    expect(ivs.size).toBe(200);
    expect(Buffer.from([...ivs][0], "base64url")).toHaveLength(12);
  });

  it("refuses truncated authentication tags", () => {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", key(), iv, { authTagLength: 4 });
    const body = Buffer.concat([c.update("", "utf8"), c.final(), c.getAuthTag()]);
    const forged = `v1:${iv.toString("base64url")}:${body.toString("base64url")}`;
    expect(() => decryptField(forged)).toThrow();
  });

  it("refuses tampered ciphertext", () => {
    const [v, iv, body] = encryptField("+919876543210").split(":");
    const raw = Buffer.from(body, "base64url");
    raw[0] ^= 1;
    expect(() => decryptField(`${v}:${iv}:${raw.toString("base64url")}`)).toThrow();
  });
});
