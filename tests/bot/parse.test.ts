import { describe, expect, it } from "vitest";
import {
  isAffirmative, isNegative, normaliseDigits, parseBookingCode, parseCategory, parseCity, parseCount, parseDate, parseFormat, parseMoney, parsePhone, parseTime,
  wantsCancellation, wantsHuman,
} from "@/lib/bot/parse";

const TODAY = "2026-12-19"; // Saturday

describe("parseDate", () => {
  it.each([
    ["today", "2026-12-19"], ["aaje", "2026-12-19"], ["આજે", "2026-12-19"], ["आज रात", "2026-12-19"], ["tonight please", "2026-12-19"],
    ["tomorrow", "2026-12-20"], ["kal raat", "2026-12-20"], ["kale", "2026-12-20"], ["aavtikale", "2026-12-20"], ["કાલે", "2026-12-20"], ["कल शाम", "2026-12-20"],
    ["parso", "2026-12-21"], ["परसों", "2026-12-21"], ["day after tomorrow", "2026-12-21"], ["પરમ દિવસે", "2026-12-21"],
    ["on Tuesday", "2026-12-22"], ["mangalvar", "2026-12-22"], ["શુક્રવાર", "2026-12-25"], ["रविवार", "2026-12-20"], ["next saturday", "2026-12-26"],
    ["25 dec", "2026-12-25"], ["Dec 24th", "2026-12-24"], ["24/12", "2026-12-24"], ["5 jan", "2027-01-05"], ["૨૩ dec", "2026-12-23"],
  ])("%s → %s", (s, d) => expect(parseDate(s, TODAY)?.dateKey).toBe(d));
  it("returns null without a date", () => expect(parseDate("2 recliners please", TODAY)).toBeNull());
});

describe("parseTime", () => {
  it("raat na 9 vaage → 21:00", () => expect(parseTime("raat na 9 vaage")?.atMinute).toBe(21 * 60));
  it("shaam ko → evening", () => expect(parseTime("shaam ko")).toMatchObject({ label: "evening", fromMinute: 960 }));
  it("bapore → afternoon", () => expect(parseTime("bapore")?.label).toBe("afternoon"));
  it("savare → morning", () => expect(parseTime("savare")?.label).toBe("morning"));
  it("સાંજે 7 વાગે → 19:00", () => expect(parseTime("સાંજે 7 વાગે")?.atMinute).toBe(19 * 60));
  it("रात 10 बजे → 22:00", () => expect(parseTime("रात 10 बजे")?.atMinute).toBe(22 * 60));
  it("9:30 pm", () => expect(parseTime("the 9:30 pm show")?.atMinute).toBe(21 * 60 + 30));
  it("21:15", () => expect(parseTime("21:15")?.atMinute).toBe(21 * 60 + 15));
  it("after 6", () => expect(parseTime("after 6 pm")).toMatchObject({ label: "after", fromMinute: 18 * 60 }));
  it("bare 7 baje assumes evening", () => expect(parseTime("7 baje")?.atMinute).toBe(19 * 60));
  it("11 am stays morning", () => expect(parseTime("11 am")?.atMinute).toBe(11 * 60));
  it("tonight → night", () => expect(parseTime("anything tonight?")?.label).toBe("night"));
  it("null without time words", () => expect(parseTime("2 recliners")).toBeNull());
});

describe("counts, money and words", () => {
  it.each([
    ["2 tickets", 2], ["mujhe 3 tickets chahiye", 3], ["be ticket joie", 2], ["tran jan", 3], ["do tikit", 2], ["teen log", 3], ["4 recliner seats", 4],
    ["બે ટિકિટ", 2], ["दो टिकट", 2], ["for 5", 5], ["૩ સીટ", 3], ["2 recliner seats che?", 2],
  ])("count: %s → %d", (s, n) => expect(parseCount(s)).toBe(n));
  it("no count", () => expect(parseCount("do you have shows tonight")).toBeNull());
  it.each([
    ["so rupiya", 10000], ["do sau rupaye", 20000], ["₹300", 30000], ["500 rs", 50000], ["paanch so", 50000], ["1,200 rupees", 120000], ["ek hajar", 100000],
  ])("money: %s → %d", (s, p) => expect(parseMoney(s)).toBe(p));
  it("digits", () => expect(normaliseDigits("૧૨ / १२")).toBe("12 / 12"));
  it("categories", () => {
    expect(parseCategory("2 recliner seats")).toBe("recliner");
    expect(parseCategory("રિક્લાઇનર")).toBe("recliner");
    expect(parseCategory("premium please")).toBe("prime");
    expect(parseCategory("wheelchair space")).toBe("wheelchair");
  });
  it("formats", () => {
    expect(parseFormat("imax wala")).toBe("vistara");
    expect(parseFormat("4dx")).toBe("rumble");
    expect(parseFormat("3D")).toBe("3d");
  });
  it("cities", () => {
    expect(parseCity("Surat mein")).toBe("surat");
    expect(parseCity("amdavad ma")).toBe("ahmedabad");
    expect(parseCity("બરોડા")).toBeNull();
    expect(parseCity("baroda")).toBe("vadodara");
    expect(parseCity("રાજકોટ")).toBe("rajkot");
  });
  it("phone, code", () => {
    expect(parsePhone("my number is 98765 43210")).toBe("+919876543210");
    expect(parsePhone("+91-98765-43210")).toBe("+919876543210");
    expect(parsePhone("12345")).toBeNull();
    expect(parseBookingCode("booking iv7k3qpa please")).toBe("IV7K3QPA");
  });
  it("yes/no", () => {
    for (const y of ["yes", "Haan", "ha", "હા", "हाँ", "ok go ahead", "theek hai", "kar do"]) expect(isAffirmative(y)).toBe(true);
    for (const n of ["no", "nahi", "ના", "नहीं", "rehne do"]) expect(isNegative(n)).toBe(true);
    expect(isAffirmative("not sure")).toBe(false);
  });
  it("intents", () => {
    expect(wantsCancellation("mare ticket cancel karvi che")).toBe(true);
    expect(wantsCancellation("टिकट रद्द करना है")).toBe(true);
    expect(wantsHuman("can I talk to a real person")).toBe(true);
    expect(wantsHuman("box office se baat karni hai")).toBe(true);
  });
});
