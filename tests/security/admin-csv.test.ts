import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/admin/csv";

describe("CSV export", () => {
  it("defuses every formula trigger, including tab and carriage return", () => {
    const names = ['=HYPERLINK("http://x")', "+1+1", "-2+3", "@SUM(A1)", "\t=1+1", "\r=1+1"];
    for (const name of names) {
      const csv = toCsv([{ name }]);
      expect(csv.slice(csv.indexOf("\r\n") + 2).replace(/^"/, "")).toMatch(/^'/);
    }
  });

  it("leaves plain and negative numbers alone", () => {
    expect(toCsv([{ a: "-12.50", b: -3, c: "Ravi" }])).toBe("a,b,c\r\n-12.50,-3,Ravi");
  });
});
