import { mkdtempSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createComplaint } from "@/lib/care/complaints";
import { sniffImage, stripMetadata } from "@/lib/care/storage";
import { resetFixtures } from "../helpers/fixtures";

const dir = mkdtempSync(path.join(tmpdir(), "care-"));
process.env.CARE_STORAGE = "local";
process.env.CARE_STORAGE_DIR = dir;

/** A JPEG carrying an EXIF block with a GPS marker, then the image data. */
const exifJpeg = () => {
  const exif = Buffer.from("Exif\0\0GPSLatitude 23.0225 N GPSLongitude 72.5714 E Pixel 8 Pro");
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([0, exif.length + 2]), exif]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9]);
  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sos]));
};

describe("anonymous safety reports", () => {
  beforeEach(async () => {
    await resetFixtures();
    await db.execute(sql`truncate complaints cascade`);
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  it("keep nothing that links back to the reporter's browser, chat or phone", async () => {
    const [conv] = await db
      .insert(schema.conversations)
      .values({ channel: "web", sessionId: "s".repeat(32) })
      .returning();
    const { complaint } = await createComplaint({
      category: "safety",
      description: "A man kept following women near screen 2",
      channel: "safety",
      anonymous: true,
      phone: "9876500011",
      sessionId: "s".repeat(32),
      conversationId: conv.id,
      files: [{ bytes: exifJpeg(), mime: "image/jpeg" }],
    });
    const row = await db.query.complaints.findFirst({
      where: (c, { eq }) => eq(c.id, complaint.id),
    });
    expect(row).toMatchObject({ sessionId: null, conversationId: null, anonymous: true });
    const stored = await readFile(path.join(dir, row!.evidence[0].key));
    expect(stored.toString("latin1")).not.toMatch(/GPS|Exif|Pixel/);
    expect([stored[0], stored[1]]).toEqual([0xff, 0xd8]);
  });
});

describe("photo metadata", () => {
  const chunk = (type: string, data: string) => {
    const d = Buffer.from(data, "latin1");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(d.length);
    return Buffer.concat([len, Buffer.from(type, "latin1"), d, Buffer.alloc(4)]);
  };

  it("drops PNG text and EXIF chunks and keeps the image chunks", () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", "x".repeat(13)),
      chunk("tEXt", "Author\0Priya Shah"),
      chunk("eXIf", "GPS 23.02 72.57"),
      chunk("IDAT", "pixels"),
      chunk("IEND", ""),
    ]);
    const out = Buffer.from(stripMetadata(new Uint8Array(png), "image/png"));
    expect(out.toString("latin1")).not.toMatch(/Priya|GPS/);
    expect(out.toString("latin1")).toMatch(/IHDR[\s\S]*IDAT[\s\S]*IEND/);
    expect(sniffImage(out)).toBe("image/png");
  });

  it("drops WebP EXIF and XMP chunks and fixes the RIFF size", () => {
    const riff = (type: string, data: string) => {
      const d = Buffer.from(data, "latin1");
      const len = Buffer.alloc(4);
      len.writeUInt32LE(d.length);
      return Buffer.concat([Buffer.from(type), len, d, Buffer.alloc(d.length & 1)]);
    };
    const body = Buffer.concat([
      riff("VP8X", "\x0c" + "\0".repeat(9)),
      riff("VP8 ", "pixels"),
      riff("EXIF", "GPS 23.02 72.57"),
      riff("XMP ", "<x:creator>Priya</x:creator>"),
    ]);
    const head = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]);
    head.writeUInt32LE(body.length + 4, 4);
    const out = Buffer.from(
      stripMetadata(new Uint8Array(Buffer.concat([head, body])), "image/webp"),
    );
    expect(out.toString("latin1")).not.toMatch(/Priya|GPS/);
    expect(out.readUInt32LE(4)).toBe(out.length - 8);
    expect(out[20] & 0x0c).toBe(0);
    expect(sniffImage(out)).toBe("image/webp");
  });
});
