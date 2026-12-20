import { beforeEach, describe, expect, it } from "vitest";
import {
  isAffirmative,
  isNegative,
  normaliseDigits,
  numberWord,
  parseCount,
  parseDate,
  parseTime,
  saysAny,
  wantsCancellation,
  wantsHuman,
} from "@/lib/bot/parse";
import { chat, setup } from "./helpers";

const TODAY = "2026-12-19"; // Saturday
const TOMORROW = "2026-12-20";
const DAY_AFTER = "2026-12-21";
const FRIDAY = "2026-12-25";

interface Case {
  tomorrow: string;
  dayAfter?: string;
  friday: string;
  evening7: string;
  after: string;
  count3: string;
  lookup: string;
  cinemas: string;
  yes: string;
  no: string;
}

const CASES: Record<string, Case> = {
  marathi: {
    tomorrow: "udya sandhyakali",
    dayAfter: "परवा",
    friday: "shukravar la",
    evening7: "sandhyakali 7 vajta",
    after: "६ वाजता नंतर",
    count3: "teen tikite",
    lookup: "majhi booking dakhva",
    cinemas: "Max Cinema kuthe aahe?",
    yes: "होय",
    no: "nako",
  },
  tanglish: {
    tomorrow: "naalaikku show iruka",
    dayAfter: "naalanniki",
    friday: "velli kizhamai",
    evening7: "saayangalam 7 manikku",
    after: "6 manikku apram",
    count3: "moonu ticket venum",
    lookup: "en booking paakanum",
    cinemas: "theatre enga irukku",
    yes: "aama",
    no: "vendam",
  },
  tamil: {
    tomorrow: "நாளைக்கு",
    friday: "வெள்ளி",
    evening7: "மாலை 7 மணிக்கு",
    after: "6 மணிக்கு பிறகு",
    count3: "மூன்று டிக்கெட்",
    lookup: "என் டிக்கெட்",
    cinemas: "எங்கே இருக்கு",
    yes: "சரி",
    no: "வேண்டாம்",
  },
  telugu: {
    tomorrow: "repu night show",
    dayAfter: "ఎల్లుండి",
    friday: "sukravaram",
    evening7: "సాయంత్రం 7 గంటలకు",
    after: "6 gantalaki tarvata",
    count3: "moodu tickets",
    lookup: "naa booking chupinchu",
    cinemas: "theatre ekkada",
    yes: "avunu",
    no: "vaddu",
  },
  kannada: {
    tomorrow: "naale",
    dayAfter: "ನಾಡಿದ್ದು",
    friday: "ಶುಕ್ರವಾರ",
    evening7: "sanje 7 gantege",
    after: "6 gantege nantara",
    count3: "mooru ticket",
    lookup: "nanna booking",
    cinemas: "Max Cinema elli ide",
    yes: "houdu",
    no: "beda",
  },
  malayalam: {
    tomorrow: "naale vaikittu",
    dayAfter: "mattannal",
    friday: "വെള്ളി",
    evening7: "vaikunneram 7 manikku",
    after: "6 manikku shesham",
    count3: "moonnu ticket",
    lookup: "ente booking",
    cinemas: "theatre evide",
    yes: "sheri",
    no: "venda",
  },
  banglish: {
    tomorrow: "kalke sondhay",
    dayAfter: "porshu",
    friday: "shukrobar",
    evening7: "sondhya 7 tay",
    after: "6 tay pore",
    count3: "tin jon",
    lookup: "amar booking",
    cinemas: "hall kothay",
    yes: "hya",
    no: "na",
  },
  bengali: {
    tomorrow: "আগামীকাল",
    friday: "শুক্রবার",
    evening7: "সন্ধ্যা ৭ টায়",
    after: "৬ টায় পরে",
    count3: "তিন টিকিট",
    lookup: "আমার টিকিট",
    cinemas: "কোথায়",
    yes: "হ্যাঁ",
    no: "না",
  },
  punjabi: {
    tomorrow: "ਕੱਲ੍ਹ ਸ਼ਾਮ",
    friday: "shukarvar",
    evening7: "ਸ਼ਾਮ 7 ਵਜੇ",
    after: "੬ ਵਜੇ ਤੋਂ ਬਾਅਦ",
    count3: "ਤਿੰਨ ਟਿਕਟ",
    lookup: "ਮੇਰੀ ਟਿਕਟ",
    cinemas: "cinema kithe hai",
    yes: "ਹਾਂਜੀ",
    no: "ਨਹੀਂ",
  },
  odia: {
    tomorrow: "kaali",
    dayAfter: "paradina",
    friday: "sukrabara",
    evening7: "sandhya 7 tare",
    after: "6 tare pare",
    count3: "tini jana",
    lookup: "mo booking",
    cinemas: "hall kouthi",
    yes: "ହଁ",
    no: "ନାହିଁ",
  },
  urdu: {
    tomorrow: "کل شام",
    dayAfter: "پرسوں",
    friday: "جمعہ",
    evening7: "شام 7 بجے",
    after: "۶ بجے کے بعد",
    count3: "تین ٹکٹ",
    lookup: "میری بکنگ",
    cinemas: "سینما کہاں ہے",
    yes: "جی",
    no: "نہیں",
  },
  assamese: {
    tomorrow: "kaili",
    dayAfter: "porohi",
    friday: "শুক্ৰবাৰ",
    evening7: "xandhiya 7 bojat",
    after: "6 bojat pisot",
    count3: "তিনি জন",
    lookup: "mur booking",
    cinemas: "hall kot ase",
    yes: "হয়",
    no: "nohoy",
  },
};

describe.each(Object.entries(CASES))("guided parsing: %s", (_, c) => {
  it("reads dates", () => {
    expect(parseDate(c.tomorrow, TODAY)?.dateKey).toBe(TOMORROW);
    if (c.dayAfter) expect(parseDate(c.dayAfter, TODAY)?.dateKey).toBe(DAY_AFTER);
    expect(parseDate(c.friday, TODAY)?.dateKey).toBe(FRIDAY);
  });
  it("reads times", () => {
    expect(parseTime(c.evening7)?.atMinute).toBe(19 * 60);
    expect(parseTime(c.after)).toMatchObject({ label: "after", fromMinute: 18 * 60 });
  });
  it("reads counts", () => expect(parseCount(c.count3)).toBe(3));
  it("reads intents", () => {
    expect(saysAny(c.lookup, "lookup")).toBe(true);
    expect(saysAny(c.cinemas, "cinemas")).toBe(true);
    expect(isAffirmative(c.yes)).toBe(true);
    expect(isNegative(c.no)).toBe(true);
    expect(isAffirmative(c.no)).toBe(false);
  });
});

describe("lexicon edges", () => {
  it("normalises every Indic and Arabic digit block", () =>
    expect(normaliseDigits("০৭ ੭ ୭ ௭ ౭ ೭ ൭ ٧ ۷ ७ ૭")).toBe("07 7 7 7 7 7 7 7 7 7 7"));
  it("does not read a word inside another word", () => {
    expect(parseDate("আজ সকালে", TODAY)?.dateKey).toBe(TODAY);
    expect(parseDate("आजकल", TODAY)?.dateKey).toBe(TODAY);
  });
  it("keeps Gujlish chhe and Bengali age out of the tables", () => {
    expect(parseCount("2 recliner seats che?")).toBe(2);
    expect(parseTime("7 baje ke age")?.label).toBe("exact");
  });
  it("reads bare number words for the count step", () => {
    expect(numberWord("don")).toBe(2);
    expect(numberWord("இரண்டு")).toBe(2);
    expect(numberWord("hello")).toBeNull();
  });
  it("routes cancel and hand-off words", () => {
    expect(wantsCancellation("ticket batil korte chai")).toBe(true);
    expect(wantsCancellation("టికెట్ రద్దు చేయండి")).toBe(true);
    expect(wantsHuman("మనిషితో మాట్లాడాలి")).toBe(true);
    expect(wantsHuman("माणूस हवा")).toBe(true);
  });
});

describe("guided engine with regional text", () => {
  beforeEach(async () => {
    await setup();
  });

  it("Marathi: reads date and count from one message", async () => {
    const c = chat();
    await c.say("मला उद्या 2 तिकिटे हवी आहेत");
    const { ctx } = await c.ctx();
    expect(ctx.count).toBe(2);
    expect(ctx.date).toBeDefined();
  });

  it("Tanglish: a lookup goes to the booking lookup", async () => {
    const c = chat();
    const t = await c.say("en booking paakanum");
    const { ctx } = await c.ctx();
    expect(ctx.flow).toBe("lookup_code");
    expect(t.text).toBeTruthy();
  });
});
