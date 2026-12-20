import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_MAX_FILES = 3;

/** Trusts the bytes, never the declared type: only JPEG, PNG and WebP pass. */
export function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x))
    return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

const mode = () => process.env.CARE_STORAGE ?? (process.env.VERCEL ? "none" : "local");
const localDir = () => process.env.CARE_STORAGE_DIR ?? path.join(process.cwd(), "storage", "care");
const safeKey = (key: string) => {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+\.(jpg|png|webp)$/.test(key)) throw new Error("Bad storage key");
  return key;
};

const sha256 = (d: string | Uint8Array) => createHash("sha256").update(d).digest("hex");
const hmac = (k: string | Buffer, d: string) => createHmac("sha256", k).update(d).digest();

/** S3 (AWS Mumbai or any S3-compatible store) with a hand-rolled SigV4, so no SDK dependency. */
async function s3(method: "PUT" | "GET", key: string, body?: Uint8Array, mime?: string) {
  const region = process.env.S3_REGION ?? "ap-south-1";
  const bucket = process.env.S3_BUCKET!;
  const endpoint = (process.env.S3_ENDPOINT ?? `https://s3.${region}.amazonaws.com`).replace(
    /\/$/,
    "",
  );
  const url = new URL(`${endpoint}/${bucket}/${key}`);
  const now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const date = now.slice(0, 8);
  const payload = sha256(body ?? "");
  const headers: Record<string, string> = {
    host: url.host,
    "x-amz-content-sha256": payload,
    "x-amz-date": now,
  };
  const signed = Object.keys(headers).sort();
  const canonical = [
    method,
    url.pathname,
    "",
    ...signed.map((h) => `${h}:${headers[h]}`),
    "",
    signed.join(";"),
    payload,
  ].join("\n");
  const scope = `${date}/${region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", now, scope, sha256(canonical)].join("\n");
  const kSigning = ["s3", "aws4_request"].reduce(
    (k, d) => hmac(k, d),
    hmac(hmac(`AWS4${process.env.S3_SECRET_ACCESS_KEY}`, date), region),
  );
  const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
  const res = await fetch(url, {
    method,
    body: body as BodyInit | undefined,
    headers: {
      ...headers,
      ...(mime ? { "content-type": mime } : {}),
      authorization: `AWS4-HMAC-SHA256 Credential=${process.env.S3_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${signature}`,
    },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`S3 ${method} ${res.status}`);
  return res;
}

export const storageReady = () => mode() === "local" || mode() === "s3";

/** Stores a private file and returns its key. Never written under public/. */
export async function putEvidence(folder: string, bytes: Uint8Array, mime: string) {
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const key = safeKey(`${folder}/${randomUUID()}.${ext}`);
  if (mode() === "s3") await s3("PUT", key, bytes, mime);
  else if (mode() === "local") {
    await mkdir(path.join(localDir(), folder), { recursive: true });
    await writeFile(path.join(localDir(), key), bytes);
  } else throw new Error("Evidence storage is not configured");
  return key;
}

export async function getEvidence(key: string): Promise<Uint8Array | null> {
  safeKey(key);
  try {
    if (mode() === "s3") return new Uint8Array(await (await s3("GET", key)).arrayBuffer());
    if (mode() === "local") return new Uint8Array(await readFile(path.join(localDir(), key)));
  } catch {
    return null;
  }
  return null;
}
