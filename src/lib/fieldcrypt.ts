import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

function keyFrom(raw: string | undefined) {
  if (!raw) return null;
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("FIELD_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  return k;
}

function keys() {
  const current = keyFrom(process.env.FIELD_ENCRYPTION_KEY);
  if (!current && process.env.NODE_ENV === "production")
    throw new Error("FIELD_ENCRYPTION_KEY is not set");
  const fallback = createHash("sha256")
    .update(`field:${process.env.BETTER_AUTH_SECRET ?? "dev"}`)
    .digest();
  return {
    current: current ?? fallback,
    previous: keyFrom(process.env.FIELD_ENCRYPTION_KEY_PREVIOUS),
  };
}

/** AES-256-GCM. Output: `v1:<iv>:<ciphertext+tag>`, base64url. */
export function encryptField(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keys().current, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final(), c.getAuthTag()]);
  return `v1:${iv.toString("base64url")}:${body.toString("base64url")}`;
}

export function decryptField(stored: string) {
  const [v, iv, body] = stored.split(":");
  if (v !== "v1" || !iv || !body) throw new Error("Not an encrypted field");
  const raw = Buffer.from(body, "base64url");
  const { current, previous } = keys();
  for (const key of [current, previous]) {
    if (!key) continue;
    try {
      const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), {
        authTagLength: 16,
      });
      d.setAuthTag(raw.subarray(raw.length - 16));
      return Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString(
        "utf8",
      );
    } catch {}
  }
  throw new Error("Field could not be decrypted with the current or previous key");
}

export const encryptMaybe = (v: string | null | undefined) => (v ? encryptField(v) : null);
export const decryptMaybe = (v: string | null | undefined) => (v ? decryptField(v) : null);

/** Keyed hash for equality lookups on an encrypted column (e.g. find by phone). */
export const blindIndex = (v: string) =>
  createHmac("sha256", keys().current).update(v.trim().toLowerCase()).digest("base64url");
