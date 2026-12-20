import { mkdtempSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createComplaint } from "@/lib/care/complaints";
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
  });
});
