import { describe, expect, it } from "vitest";
import { base32, totp, unbase32, verifyTotp } from "@/lib/admin/totp";
import { blindIndex, decryptField, encryptField } from "@/lib/fieldcrypt";

describe("totp", () => {
  const secret = base32(Buffer.from("12345678901234567890"));

  it("matches the RFC 6238 SHA-1 vectors", () => {
    expect(totp(secret, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(totp(secret, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(totp(secret, Math.floor(2000000000 / 30), 8)).toBe("69279037");
  });

  it("round-trips base32", () => {
    expect(unbase32(secret).toString()).toBe("12345678901234567890");
  });

  it("accepts one step of drift and refuses replays", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotp(secret, totp(secret, step - 1), 0, now)).toBe(step - 1);
    expect(verifyTotp(secret, totp(secret, step), step, now)).toBeNull();
    expect(verifyTotp(secret, totp(secret, step - 2), 0, now)).toBeNull();
    expect(verifyTotp(secret, "12345", 0, now)).toBeNull();
  });
});

describe("field encryption", () => {
  it("round-trips and never repeats a ciphertext", () => {
    const a = encryptField("+919876543210");
    const b = encryptField("+919876543210");
    expect(a).not.toBe(b);
    expect(a).not.toContain("9876543210");
    expect(decryptField(a)).toBe("+919876543210");
  });

  it("rejects a tampered value", () => {
    const a = encryptField("ops@maxcinema.in");
    const [v, iv, body] = a.split(":");
    const flipped = body[0] === "A" ? `B${body.slice(1)}` : `A${body.slice(1)}`;
    expect(() => decryptField(`${v}:${iv}:${flipped}`)).toThrow();
  });

  it("decrypts with the previous key during rotation", () => {
    const old = Buffer.alloc(32, 7).toString("base64");
    process.env.FIELD_ENCRYPTION_KEY = old;
    const sealed = encryptField("secret");
    process.env.FIELD_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    process.env.FIELD_ENCRYPTION_KEY_PREVIOUS = old;
    expect(decryptField(sealed)).toBe("secret");
    delete process.env.FIELD_ENCRYPTION_KEY_PREVIOUS;
    expect(() => decryptField(sealed)).toThrow();
    delete process.env.FIELD_ENCRYPTION_KEY;
  });

  it("gives a stable blind index", () => {
    expect(blindIndex(" Ops@MaxCinema.in")).toBe(blindIndex("ops@maxcinema.in"));
  });
});
