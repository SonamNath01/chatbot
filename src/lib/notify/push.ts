import "server-only";
import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  hkdfSync,
  randomBytes,
  sign,
} from "node:crypto";
import type { PushSub } from "@/db/tables/account";

const b64u = (s: string) => Buffer.from(s, "base64url");

export const pushConfigured = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

/** RFC 8291 aes128gcm payload encryption for one subscription. */
export function encryptPayload(sub: PushSub, payload: string, salt = randomBytes(16)) {
  const uaPublic = b64u(sub.keys.p256dh);
  const ecdh = createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, b64u(sub.keys.auth), keyInfo, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([
    cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/** VAPID (RFC 8292) authorization header for the push service behind `endpoint`. */
export function vapidHeader(endpoint: string, now = Date.now()) {
  const pub = b64u(process.env.VAPID_PUBLIC_KEY!);
  const key = createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      d: process.env.VAPID_PRIVATE_KEY!,
      x: pub.subarray(1, 33).toString("base64url"),
      y: pub.subarray(33, 65).toString("base64url"),
    },
    format: "jwk",
  });
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: process.env.VAPID_SUBJECT || "mailto:care@maxcinema.in",
  })}`;
  const sig = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${sig.toString("base64url")}, k=${process.env.VAPID_PUBLIC_KEY}`;
}

/** Returns "gone" when the browser unsubscribed, so the caller can forget the subscription. */
export async function sendPush(
  sub: PushSub,
  message: { title: string; body: string; url: string },
) {
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      authorization: vapidHeader(sub.endpoint),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: "86400",
      urgency: "normal",
    },
    body: new Uint8Array(encryptPayload(sub, JSON.stringify(message))),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404 || res.status === 410) return "gone" as const;
  return res.ok ? ("sent" as const) : ("failed" as const);
}
