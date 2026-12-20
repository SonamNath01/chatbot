import { inflateRawSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { toXlsx } from "@/lib/admin/xlsx";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const { GET } = await import("@/app/api/admin/bookings/export/route");

function sheet(buf: Buffer) {
  const at = buf.indexOf("xl/worksheets/sheet1.xml");
  const size = buf.readUInt32LE(at - 12);
  return inflateRawSync(buf.subarray(at + 24, at + 24 + size)).toString("utf8");
}

describe("bookings export", () => {
  beforeAll(async () => {
    await resetFixtures();
    await clearStaffUsers();
  });

  it("records every customer-data export in the audit log", async () => {
    const { cookie } = (await signInAs("analyst"))!;
    for (const format of ["csv", "xlsx"]) {
      const res = await GET(
        new Request(`http://localhost/api/admin/bookings/export?format=${format}`, {
          headers: { cookie },
        }),
        {} as never,
      );
      expect(res.status).toBe(200);
    }
    const rows = await db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.action, "bookings.export"));
    expect(rows).toHaveLength(2);
  });

  it("writes formula-looking text as plain strings in Excel files", () => {
    const xml = sheet(toXlsx([{ name: '=HYPERLINK("http://x","y")', n: 3 }]));
    expect(xml).not.toContain("<f>");
    expect(xml).toContain('t="inlineStr"');
  });
});
