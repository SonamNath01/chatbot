import "server-only";
import { execFileSync } from "node:child_process";
import { createHash, createPrivateKey, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32 } from "node:zlib";
import type { BookingView } from "@/lib/booking/lookup";
import { signTicket } from "@/lib/booking/tickets";
import { fmtIST } from "@/lib/time";

const appUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
const seatText = (v: BookingView) => v.seats.map((s) => s.label).join(", ");

/* ---------- Google Wallet ---------- */

export const googleWalletReady = () =>
  !!(
    process.env.GOOGLE_WALLET_ISSUER_ID &&
    process.env.GOOGLE_WALLET_SA_EMAIL &&
    process.env.GOOGLE_WALLET_SA_KEY
  );

/** The "Save to Google Wallet" JWT claims for one booking (event ticket object, class pre-created). */
export function googleWalletClaims(v: BookingView) {
  const issuer = process.env.GOOGLE_WALLET_ISSUER_ID || "ISSUER_ID";
  return {
    iss: process.env.GOOGLE_WALLET_SA_EMAIL || "service-account@example.iam.gserviceaccount.com",
    aud: "google",
    typ: "savetowallet",
    origins: [appUrl()],
    payload: {
      eventTicketObjects: [
        {
          id: `${issuer}.${v.id}`,
          classId: `${issuer}.maxcinema_ticket`,
          state: "ACTIVE",
          ticketHolderName: v.contact.name ?? undefined,
          reservationInfo: { confirmationCode: v.code },
          seatInfo: { seat: { defaultValue: { language: "en-IN", value: seatText(v) } } },
          barcode: { type: "QR_CODE", value: signTicket(v.id, v.code), alternateText: v.code },
          validTimeInterval: { start: { date: v.show.startsAt }, end: { date: v.show.endsAt } },
          textModulesData: [
            { id: "film", header: "Film", body: v.film.title },
            {
              id: "show",
              header: "Show",
              body: `${fmtIST(v.show.startsAt, "EEE d MMM, h:mm a")} · ${v.show.screenName}`,
            },
            { id: "cinema", header: "Cinema", body: `${v.cinema.name}, ${v.cinema.address}` },
          ],
          heroImage: {
            sourceUri: {
              uri: v.film.backdropUrl.startsWith("http")
                ? v.film.backdropUrl
                : `${appUrl()}${v.film.backdropUrl}`,
            },
          },
        },
      ],
    },
  };
}

/** Signs the claims with the service-account key (RS256). Null until the env keys are set. */
export function googleWalletSaveUrl(v: BookingView) {
  if (!googleWalletReady()) return null;
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc(googleWalletClaims(v))}`;
  const key = createPrivateKey(process.env.GOOGLE_WALLET_SA_KEY!.replace(/\\n/g, "\n"));
  const sig = sign("sha256", Buffer.from(unsigned), key).toString("base64url");
  return `https://pay.google.com/gp/v/save/${unsigned}.${sig}`;
}

/* ---------- Apple Wallet (.pkpass) ---------- */

export const appleWalletReady = () =>
  !!(
    process.env.APPLE_PASS_TYPE_ID &&
    process.env.APPLE_TEAM_ID &&
    process.env.APPLE_PASS_CERT &&
    process.env.APPLE_PASS_KEY &&
    process.env.APPLE_WWDR_CERT
  );

export function applePassJson(v: BookingView) {
  return {
    formatVersion: 1,
    passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID || "pass.in.maxcinema.ticket",
    teamIdentifier: process.env.APPLE_TEAM_ID || "TEAMID",
    serialNumber: v.id,
    organizationName: "Max Cinema",
    description: `Max Cinema ticket: ${v.film.title}`,
    logoText: "Max Cinema",
    foregroundColor: "rgb(244, 241, 234)",
    backgroundColor: "rgb(10, 10, 9)",
    labelColor: "rgb(243, 182, 91)",
    relevantDate: v.show.startsAt,
    expirationDate: v.show.endsAt,
    locations: [
      {
        latitude: v.cinema.lat,
        longitude: v.cinema.lng,
        relevantText: `${v.film.title} at ${v.cinema.name}`,
      },
    ],
    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: signTicket(v.id, v.code),
        messageEncoding: "iso-8859-1",
        altText: v.code,
      },
    ],
    eventTicket: {
      primaryFields: [{ key: "film", label: "FILM", value: v.film.title }],
      secondaryFields: [
        { key: "when", label: "SHOW", value: fmtIST(v.show.startsAt, "EEE d MMM, h:mm a") },
        { key: "screen", label: "SCREEN", value: v.show.screenName },
      ],
      auxiliaryFields: [
        { key: "seats", label: "SEATS", value: seatText(v) },
        { key: "code", label: "BOOKING", value: v.code },
      ],
      backFields: [
        {
          key: "cinema",
          label: "Cinema",
          value: `${v.cinema.name}\n${v.cinema.address}\n${v.cinema.phone}`,
        },
      ],
    },
  };
}

/** pass.json and images, plus manifest.json (SHA-1 of every file), exactly as the pass will ship. */
export function applePassFiles(v: BookingView, images: Record<string, Buffer>) {
  const files: Record<string, Buffer> = {
    "pass.json": Buffer.from(JSON.stringify(applePassJson(v))),
    ...images,
  };
  const manifest = Object.fromEntries(
    Object.entries(files).map(([name, buf]) => [
      name,
      createHash("sha1").update(buf).digest("hex"),
    ]),
  );
  return { ...files, "manifest.json": Buffer.from(JSON.stringify(manifest)) };
}

/** Detached PKCS#7 signature of manifest.json. Needs the pass certificate, its key and Apple's WWDR certificate (PEM paths). */
export function signManifest(manifest: Buffer) {
  const dir = mkdtempSync(join(tmpdir(), "pkpass-"));
  try {
    writeFileSync(join(dir, "manifest.json"), manifest);
    execFileSync("openssl", [
      "smime",
      "-binary",
      "-sign",
      "-outform",
      "DER",
      "-signer",
      process.env.APPLE_PASS_CERT!,
      "-inkey",
      process.env.APPLE_PASS_KEY!,
      "-certfile",
      process.env.APPLE_WWDR_CERT!,
      "-in",
      join(dir, "manifest.json"),
      "-out",
      join(dir, "signature"),
      ...(process.env.APPLE_PASS_KEY_PASSWORD ? ["-passin", `env:APPLE_PASS_KEY_PASSWORD`] : []),
    ]);
    return readFileSync(join(dir, "signature"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Minimal stored (uncompressed) zip: all a .pkpass needs. */
export function zip(files: Record<string, Buffer>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, n, data);
    centrals.push(central, n);
    offset += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}
