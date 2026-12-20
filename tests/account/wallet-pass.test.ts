import { execFileSync } from "node:child_process";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  appleWalletReady,
  applePassFiles,
  googleWalletReady,
  googleWalletSaveUrl,
  signManifest,
  zip,
} from "@/lib/account/wallet-pass";
import type { BookingView } from "@/lib/booking/lookup";

const view = {
  id: "11111111-1111-1111-1111-111111111111",
  code: "IVABC234",
  status: "paid",
  contact: { name: "Asha" },
  seats: [{ label: "F7" }, { label: "F8" }],
  film: { title: "Test Film", backdropUrl: "/films/test.jpg" },
  show: {
    startsAt: "2026-12-24T15:30:00.000Z",
    endsAt: "2026-12-24T18:00:00.000Z",
    screenName: "Screen 1",
  },
  cinema: { name: "Max Cinema CG Road", address: "CG Road", phone: "079", lat: 23, lng: 72.5 },
} as unknown as BookingView;

const ENV = [
  "GOOGLE_WALLET_ISSUER_ID",
  "GOOGLE_WALLET_SA_EMAIL",
  "GOOGLE_WALLET_SA_KEY",
  "APPLE_PASS_TYPE_ID",
  "APPLE_TEAM_ID",
  "APPLE_PASS_CERT",
  "APPLE_PASS_KEY",
  "APPLE_WWDR_CERT",
];
afterEach(() => {
  for (const k of ENV) delete process.env[k];
});

describe("Google Wallet", () => {
  it("stays hidden without keys", () => {
    expect(googleWalletReady()).toBe(false);
    expect(googleWalletSaveUrl(view)).toBeNull();
  });

  it("signs a save link that verifies with the service-account key", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.GOOGLE_WALLET_ISSUER_ID = "3388000000012345678";
    process.env.GOOGLE_WALLET_SA_EMAIL = "wallet@max.iam.gserviceaccount.com";
    process.env.GOOGLE_WALLET_SA_KEY = privateKey
      .export({ type: "pkcs8", format: "pem" })
      .toString()
      .replace(/\n/g, "\\n");
    const url = googleWalletSaveUrl(view)!;
    expect(url).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    const [h, p, sig] = url.split("/").pop()!.split(".");
    expect(
      verify("sha256", Buffer.from(`${h}.${p}`), publicKey, Buffer.from(sig, "base64url")),
    ).toBe(true);
    const claims = JSON.parse(Buffer.from(p, "base64url").toString());
    expect(claims).toMatchObject({ aud: "google", typ: "savetowallet" });
    const obj = claims.payload.eventTicketObjects[0];
    expect(obj.id).toBe(`3388000000012345678.${view.id}`);
    expect(obj.seatInfo.seat.defaultValue.value).toBe("F7, F8");
    expect(obj.barcode.alternateText).toBe(view.code);
  });
});

describe("Apple Wallet", () => {
  it("stays hidden without every key", () => {
    process.env.APPLE_PASS_TYPE_ID = "pass.in.maxcinema.ticket";
    expect(appleWalletReady()).toBe(false);
  });

  it("builds a manifest of SHA-1 hashes, a verifiable signature and a readable zip", () => {
    const dir = mkdtempSync(join(tmpdir(), "pass-test-"));
    try {
      const key = join(dir, "key.pem");
      const cert = join(dir, "cert.pem");
      execFileSync(
        "openssl",
        [
          "req",
          "-x509",
          "-newkey",
          "rsa:2048",
          "-nodes",
          "-subj",
          "/CN=pass.in.maxcinema.ticket",
          "-days",
          "1",
          "-keyout",
          key,
          "-out",
          cert,
        ],
        { stdio: "ignore" },
      );
      Object.assign(process.env, {
        APPLE_PASS_TYPE_ID: "pass.in.maxcinema.ticket",
        APPLE_TEAM_ID: "TEAM123456",
        APPLE_PASS_CERT: cert,
        APPLE_PASS_KEY: key,
        APPLE_WWDR_CERT: cert,
      });
      expect(appleWalletReady()).toBe(true);

      const icon = Buffer.from("png-bytes");
      const files: Record<string, Buffer> = applePassFiles(view, { "icon.png": icon });
      const manifest = JSON.parse(files["manifest.json"].toString());
      expect(manifest["icon.png"]).toBe(createHash("sha1").update(icon).digest("hex"));
      expect(manifest["pass.json"]).toBe(
        createHash("sha1").update(files["pass.json"]).digest("hex"),
      );
      const pass = JSON.parse(files["pass.json"].toString());
      expect(pass).toMatchObject({ teamIdentifier: "TEAM123456", serialNumber: view.id });

      const signature = signManifest(files["manifest.json"]);
      writeFileSync(join(dir, "manifest.json"), files["manifest.json"]);
      writeFileSync(join(dir, "signature"), signature);
      execFileSync(
        "openssl",
        [
          "smime",
          "-verify",
          "-noverify",
          "-binary",
          "-inform",
          "DER",
          "-in",
          join(dir, "signature"),
          "-content",
          join(dir, "manifest.json"),
          "-out",
          join(dir, "verified"),
        ],
        { stdio: "ignore" },
      );
      expect(readFileSync(join(dir, "verified")).equals(files["manifest.json"])).toBe(true);

      const pkpass = join(dir, "t.pkpass");
      writeFileSync(pkpass, zip({ ...files, signature }));
      const listed = execFileSync("unzip", ["-Z1", pkpass]).toString().trim().split("\n");
      expect(listed.sort()).toEqual(["icon.png", "manifest.json", "pass.json", "signature"]);
      expect(execFileSync("unzip", ["-p", pkpass, "pass.json"]).equals(files["pass.json"])).toBe(
        true,
      );
      execFileSync("unzip", ["-tq", pkpass]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
