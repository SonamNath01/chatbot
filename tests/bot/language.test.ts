import { describe, expect, it } from "vitest";
import { detectLanguage } from "@/lib/bot/language";

const lang = (s: string, prev?: Parameters<typeof detectLanguage>[1]) => detectLanguage(s, prev).language;

describe("detectLanguage", () => {
  it.each([
    ["Any recliners tonight near Bodakdev?", "en"],
    ["Book 2 tickets for The Salt Line tomorrow evening", "en"],
    ["How much is the convenience fee?", "en"],
    ["કાલે રાત્રે કયો શો છે?", "gu"],
    ["મારે 2 ટિકિટ જોઈએ છે", "gu"],
    ["कल शाम के शो में 2 टिकट चाहिए", "hi"],
    ["रिफंड कब आएगा?", "hi"],
    ["kal raat ni show ma 2 recliner seats che?", "gujlish"],
    ["mare ticket cancel karvi che", "gujlish"],
    ["parso Rajkot ma kai movie che?", "gujlish"],
    ["tame mane best seats batavo", "gujlish"],
    ["mujhe kal ke liye 3 tickets chahiye Surat mein", "hinglish"],
    ["aaj raat ka koi show hai kya?", "hinglish"],
    ["payment fail ho gaya, paise kat gaye", "hinglish"],
    ["sabse sasta show kaunsa hai", "hinglish"],
    ["Lohe Ka Shehar ke 2 ticket chahiye Vistara mein", "hinglish"],
  ])("%s → %s", (text, expected) => expect(lang(text)).toBe(expected));

  it("keeps the previous language for neutral messages", () => {
    expect(lang("2", "gu")).toBe("gu");
    expect(lang("F12, F13", "hinglish")).toBe("hinglish");
    expect(lang("IV7K3QPA", "gujlish")).toBe("gujlish");
  });
  it("reports script and confidence", () => {
    expect(detectLanguage("હા").script).toBe("gujarati");
    expect(detectLanguage("हाँ").script).toBe("devanagari");
    expect(detectLanguage("Salt Line ના 2 ticket").language).toBe("gu");
  });
});
