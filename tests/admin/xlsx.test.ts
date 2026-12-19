import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { toXlsx } from "@/lib/admin/xlsx";

/** Reads entries back through the central directory, the way Excel does. */
function unzip(buf: Buffer) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString();
    const start = local + 30 + buf.readUInt16LE(local + 26);
    out[name] = inflateRawSync(buf.subarray(start, start + size)).toString();
    p += 46 + nameLen;
  }
  return out;
}

describe("xlsx export", () => {
  it("writes a valid workbook with numbers, text and escaped characters", () => {
    const file = toXlsx(
      [
        { code: "MX7K2P", total_inr: 565.4, film: "Fast & <Furious>", note: "=1+1" },
        { code: "MX8Q", total_inr: 0, film: "ટેસ્ટ", note: null },
      ],
      "Bookings",
    );
    expect(file.subarray(0, 2).toString()).toBe("PK");
    const files = unzip(file);
    expect(Object.keys(files)).toContain("xl/worksheets/sheet1.xml");
    const sheet = files["xl/worksheets/sheet1.xml"];
    expect(sheet).toContain('<c r="B2"><v>565.4</v></c>');
    expect(sheet).toContain("Fast &amp; &lt;Furious&gt;");
    expect(sheet).toContain("ટેસ્ટ");
    expect(sheet).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1</t>');
    expect(files["xl/workbook.xml"]).toContain('name="Bookings"');
  });
});
