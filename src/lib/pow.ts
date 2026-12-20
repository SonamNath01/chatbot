import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Abuse-prone endpoints. Past `free` requests per IP in 10 minutes, each needs a solved puzzle. */
export const GUARDED: { prefix: string; group: string; free: number }[] = [
  { prefix: "/api/holds", group: "holds", free: 40 },
  { prefix: "/api/auth/phone-number/send-otp", group: "otp", free: 4 },
  { prefix: "/api/auth/email-otp/send-verification-otp", group: "otp", free: 4 },
  { prefix: "/api/booking-otp/send", group: "otp", free: 4 },
  { prefix: "/api/complaints", group: "complaints", free: 3 },
  { prefix: "/api/care", group: "complaints", free: 3 },
];

export const POW_BITS = 16;
const TTL_MS = 5 * 60_000;

const key = () =>
  createHash("sha256")
    .update(`pow:${process.env.BETTER_AUTH_SECRET ?? "dev"}`)
    .digest();
const sign = (body: string) => createHmac("sha256", key()).update(body).digest("base64url");

export function issueChallenge(now = Date.now(), bits = POW_BITS) {
  const body = `${randomBytes(12).toString("base64url")}.${now + TTL_MS}.${bits}`;
  return `${body}.${sign(body)}`;
}

export function leadingZeroBits(hash: Buffer) {
  let n = 0;
  for (const byte of hash) {
    if (byte === 0) {
      n += 8;
      continue;
    }
    return n + Math.clz32(byte) - 24;
  }
  return n;
}

/** Checks the signature, expiry and work. Returns the nonce so the caller can refuse a replay. */
export function checkSolution(header: string, now = Date.now()) {
  const [nonce, exp, bits, mac, answer] = header.split(".");
  if (!nonce || !exp || !bits || !mac || !answer) return null;
  const body = `${nonce}.${exp}.${bits}`;
  const good = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  if (Number(exp) < now) return null;
  const hash = createHash("sha256").update(`${body}.${mac}.${answer}`).digest();
  return leadingZeroBits(hash) >= Number(bits) ? nonce : null;
}

async function bump(k: string, at = Math.floor(Date.now() / 600_000) * 600_000) {
  const windowStart = new Date(at).toISOString();
  const rows = (await db.execute(sql`
    insert into rate_limits (key, window_start, count) values (${k}, ${windowStart}, 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`)) as unknown as { count: number }[];
  return Number(rows[0]?.count ?? 0);
}

/** For proxy.ts: null when the request may go through, otherwise the 428 response body. */
export async function humanCheck(path: string, ip: string, header: string | null) {
  const g = GUARDED.find((x) => path === x.prefix || path.startsWith(`${x.prefix}/`));
  if (!g || process.env.RATE_LIMIT_DISABLED === "1") return null;
  if ((await bump(`pow-count:${g.group}:${ip}`)) <= g.free) return null;
  const nonce = header ? checkSolution(header) : null;
  if (nonce && (await bump(`pow-used:${nonce}`, Number(header!.split(".")[1]))) === 1) return null;
  return {
    error: {
      code: "CHALLENGE",
      message: "Quick check that you're not a bot. Please try again.",
      challenge: issueChallenge(),
    },
  };
}
