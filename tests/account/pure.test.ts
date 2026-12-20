import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { maskGiftCode, normaliseGiftCode } from "@/lib/account/codes";
import { preferredSeats } from "@/lib/account/seat-prefs";
import { encryptPayload } from "@/lib/notify/push";
import type { SeatMapData, SeatMapSeat } from "@/lib/types";

function hall(rows = 8, cols = 12): Pick<SeatMapData, "seats" | "rows" | "screen"> {
  const seats: SeatMapSeat[] = [];
  const labels = "ABCDEFGHIJ";
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (c === 6) continue;
      seats.push({
        id: `${labels[r]}${c}`,
        label: `${labels[r]}${c}`,
        row: labels[r],
        number: c,
        category: "prime",
        x: c,
        y: r,
        pricePaise: 30000,
        state: "available",
      });
    }
  return {
    seats,
    rows: Array.from({ length: rows }, (_, r) => ({ label: labels[r], y: r })),
    screen: { id: "s", name: "S", number: 1, columns: cols, rowCount: rows, aisles: [6] },
  };
}

describe("seat preferences", () => {
  it("picks seats next to an aisle when asked", () => {
    const pick = preferredSeats(hall(), 2, { aisle: true });
    const xs = pick.map((s) => s.x);
    expect(xs.some((x) => x === 5 || x === 7 || x === 0 || x === 11)).toBe(true);
  });

  it("stays out of the front rows with 'away from the front'", () => {
    const pick = preferredSeats(hall(), 3, { back: true });
    expect(pick).toHaveLength(3);
    expect(pick[0].y).toBeGreaterThanOrEqual(3);
  });

  it("sits near the rear corners for 'near the exit'", () => {
    const pick = preferredSeats(hall(), 2, { exit: true });
    expect(pick[0].y).toBe(7);
    expect(Math.min(...pick.map((s) => Math.abs(s.x - 5.5)))).toBeGreaterThan(3);
  });

  it("keeps seats together and skips taken ones", () => {
    const h = hall(1, 4);
    h.seats[1].state = "booked";
    expect(preferredSeats(h, 3)).toEqual([]);
    expect(preferredSeats(h, 2).map((s) => s.label)).toEqual(["A2", "A3"]);
  });
});

describe("gift card codes", () => {
  it("normalises spacing and case and rejects look-alikes", () => {
    expect(normaliseGiftCode("maxg 7k3q-pa2d xy9m")).toBe("MAXG-7K3Q-PA2D-XY9M");
    expect(normaliseGiftCode("MAXG-7K3Q-PA2D-XY9")).toBeNull();
    expect(normaliseGiftCode("MAXG-7K3Q-PA2D-XY9O")).toBeNull();
    expect(maskGiftCode("MAXG-7K3Q-PA2D-XY9M")).toBe("••XY9M");
  });
});

describe("web push encryption", () => {
  it("produces an aes128gcm body the browser can decrypt (RFC 8291)", () => {
    const ua = createECDH("prime256v1");
    const uaPublic = ua.generateKeys();
    const auth = randomBytes(16);
    const body = encryptPayload(
      {
        endpoint: "https://push.example/x",
        keys: { p256dh: uaPublic.toString("base64url"), auth: auth.toString("base64url") },
      },
      '{"title":"Hi"}',
    );
    const salt = body.subarray(0, 16);
    expect(body.readUInt32BE(16)).toBe(4096);
    const idlen = body[20];
    const asPublic = body.subarray(21, 21 + idlen);
    const ct = body.subarray(21 + idlen);
    const shared = ua.computeSecret(asPublic);
    const info = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
    const ikm = Buffer.from(hkdfSync("sha256", shared, auth, info, 32));
    const cek = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
    const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
    const d = createDecipheriv("aes-128-gcm", cek, nonce);
    d.setAuthTag(ct.subarray(ct.length - 16));
    const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
    expect(plain.subarray(0, -1).toString()).toBe('{"title":"Hi"}');
    expect(plain.at(-1)).toBe(2);
  });
});
