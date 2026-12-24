import type { FilmFormat, SeatCategory } from "@/lib/types";
import { addDaysKey, istDateKey, istDayOfWeek, fromIST } from "@/lib/time";
import { lexNumbers, lexWeekday, lexWords } from "./lexicon";

const DIGIT_ZEROS = [
  0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66,
];

/** Indic (Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam) and Arabic digits → ASCII. */
export function normaliseDigits(s: string) {
  return s.replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u0D6F]/g, (d) => {
    const c = d.charCodeAt(0);
    const zero = DIGIT_ZEROS.find((z) => c >= z && c <= z + 9);
    return zero === undefined ? d : String(c - zero);
  });
}

const lower = (s: string) => normaliseDigits(s).toLowerCase().normalize("NFC");
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, words: string[]) =>
  words.some((w) =>
    /^[a-z ]+$/.test(w)
      ? new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(text)
      : new RegExp(`(?<![\\p{L}\\p{M}])${escape(w)}`, "u").test(text),
  );
const startsWithAny = (text: string, words: string[]) =>
  words.some((w) => new RegExp(`^${escape(w)}(?=$|[\\s,.!?।،؟])`, "u").test(text));

type LexField = Parameters<typeof lexWords>[0];
/** True when the text has any lexicon word for the field, in any language. */
export const saysAny = (input: string, field: LexField) => has(lower(input), lexWords(field));

/* ---------- Dates ---------- */

const TODAY = [
  "today",
  "tonight",
  "aaj",
  "aaje",
  "aje",
  "aaj raat",
  "આજે",
  "આજ",
  "आज",
  ...lexWords("today"),
];
const TOMORROW = [
  "tomorrow",
  "tmrw",
  "tmr",
  "tommorow",
  "tommorrow",
  "tomorow",
  "tomorro",
  "tomrrow",
  "kal",
  "kale",
  "kaale",
  "aavtikale",
  "avtikale",
  "aavti kale",
  "kaal",
  "કાલે",
  "આવતીકાલે",
  "કાલ",
  "कल",
  ...lexWords("tomorrow"),
];
const DAY_AFTER = [
  "day after tomorrow",
  "parso",
  "parson",
  "parsho",
  "parmdivase",
  "param divase",
  "પરમ દિવસે",
  "પરમદિવસે",
  "परसों",
  "परसो",
  ...lexWords("dayAfter"),
];

const BASE_WEEKDAYS: [number, string[]][] = [
  [0, ["sunday", "sun", "ravivar", "itvaar", "itwar", "રવિવાર", "रविवार"]],
  [1, ["monday", "mon", "somvar", "sombar", "સોમવાર", "सोमवार"]],
  [2, ["tuesday", "tue", "tues", "mangalvar", "mangalwar", "મંગળવાર", "मंगलवार"]],
  [3, ["wednesday", "wed", "budhvar", "budhwar", "બુધવાર", "बुधवार"]],
  [4, ["thursday", "thu", "thurs", "guruvar", "guruwar", "ગુરુવાર", "गुरुवार"]],
  [5, ["friday", "fri", "shukravar", "shukrawar", "શુક્રવાર", "शुक्रवार"]],
  [6, ["saturday", "sat", "shanivar", "shaniwar", "શનિવાર", "शनिवार"]],
];
const WEEKDAYS = BASE_WEEKDAYS.map(([dow, names]): [number, string[]] => [
  dow,
  [...names, ...lexWeekday(dow)],
]);
const NEXT = ["next", "aavta", "agle", "agla", "આવતા", "अगले", ...lexWords("next")];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export interface ParsedDate {
  dateKey: string;
  kind: "today" | "tomorrow" | "day_after" | "weekday" | "weekend" | "explicit";
}

export function parseDate(input: string, today = istDateKey()): ParsedDate | null {
  const t = lower(input);
  if (has(t, DAY_AFTER)) return { dateKey: addDaysKey(today, 2), kind: "day_after" };
  if (has(t, TOMORROW)) return { dateKey: addDaysKey(today, 1), kind: "tomorrow" };
  if (has(t, TODAY)) return { dateKey: today, kind: "today" };
  const todayDow = istDayOfWeek(fromIST(today, "12:00"));
  if (has(t, ["weekend", "this weekend", "વીકએન્ડ", "वीकेंड"])) {
    const add = (6 - todayDow + 7) % 7;
    return { dateKey: addDaysKey(today, add), kind: "weekend" };
  }
  for (const [dow, names] of WEEKDAYS) {
    if (has(t, names)) {
      let add = (dow - todayDow + 7) % 7;
      if (add === 0 && has(t, NEXT)) add = 7;
      return { dateKey: addDaysKey(today, add), kind: "weekday" };
    }
  }
  const [y, m] = today.split("-").map(Number);
  const dm =
    t.match(
      /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/,
    ) ?? null;
  const md =
    t.match(
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/,
    ) ?? null;
  const slash = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  let day: number | null = null;
  let month: number | null = null;
  if (dm) [day, month] = [Number(dm[1]), MONTHS.indexOf(dm[2]) + 1];
  else if (md) [day, month] = [Number(md[2]), MONTHS.indexOf(md[1]) + 1];
  else if (slash) [day, month] = [Number(slash[1]), Number(slash[2])];
  else {
    const th =
      t.match(/\b(\d{1,2})(st|nd|rd|th)\b/) ?? t.match(/\b(\d{1,2})\s*(tarikh|tarik|તારીખ|तारीख)/);
    if (th) [day, month] = [Number(th[1]), m];
  }
  if (day && month && day >= 1 && day <= 31 && month >= 1 && month <= 12) {
    let year = y;
    const key = (yy: number) =>
      `${yy}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (key(year) < today) year += 1;
    return { dateKey: key(year), kind: "explicit" };
  }
  return null;
}

/* ---------- Times ---------- */

export interface TimeWindow {
  fromMinute: number;
  toMinute: number;
  /** Exact time asked for, if any. */
  atMinute?: number;
  label: "morning" | "afternoon" | "evening" | "night" | "exact" | "after" | "before";
}

const PERIODS: [TimeWindow["label"], string[], number, number][] = [
  [
    "morning",
    [
      "morning",
      "subah",
      "savare",
      "savar",
      "સવારે",
      "સવાર",
      "सुबह",
      "matinee",
      ...lexWords("morning"),
    ],
    6 * 60,
    12 * 60,
  ],
  [
    "afternoon",
    [
      "afternoon",
      "dopahar",
      "dupahar",
      "bapore",
      "bapor",
      "બપોરે",
      "બપોર",
      "दोपहर",
      ...lexWords("afternoon"),
    ],
    12 * 60,
    16 * 60,
  ],
  [
    "evening",
    [
      "evening",
      "shaam",
      "sham",
      "saanje",
      "sanje",
      "saanj",
      "સાંજે",
      "સાંજ",
      "शाम",
      ...lexWords("evening"),
    ],
    16 * 60,
    20 * 60,
  ],
  [
    "night",
    [
      "night",
      "tonight",
      "raat",
      "raate",
      "રાત્રે",
      "રાતે",
      "રાત",
      "रात",
      "late show",
      "late night",
      ...lexWords("night"),
    ],
    19 * 60,
    24 * 60,
  ],
];

const OCLOCK = ["vaage", "vage", "vagye", "baje", "bje", "o'?clock", "વાગે", "વાગ્યે", "बजे"]
  .concat(lexWords("oclock").map(escape))
  .join("|");
const AFTER = ["after", "baad", "pachhi", "pachi", "પછી", "बाद", ...lexWords("after")];
const BEFORE = ["before", "pehle", "pahle", "pela", "pehla", "પહેલા", "पहले", ...lexWords("before")];

export function parseTime(input: string): TimeWindow | null {
  const t = lower(input);
  const period = PERIODS.find(([, words]) => has(t, words));
  const m =
    t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/) ??
    t.match(new RegExp(`\\b(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:${OCLOCK})`, "u")) ??
    t.match(/\b(?:at|around|by|@)\s*(\d{1,2})(?:[:.](\d{2}))?\b/) ??
    t.match(/\b([01]?\d|2[0-3])[:.](\d{2})\b/);
  if (m) {
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const suffix = (m[3] ?? "").replace(/\./g, "");
    if (h > 23 || min > 59) return period ? toWindow(period) : null;
    if (suffix === "pm" && h < 12) h += 12;
    else if (suffix === "am" && h === 12) h = 0;
    else if (!suffix && h < 12) {
      const p = period?.[0];
      if (p === "evening" || p === "night" || (p === "afternoon" && h < 6)) h += 12;
      else if (!p && h >= 1 && h <= 8) h += 12;
    }
    const at = h * 60 + min;
    if (has(t, AFTER)) return { fromMinute: at, toMinute: 24 * 60, atMinute: at, label: "after" };
    if (has(t, BEFORE)) return { fromMinute: 6 * 60, toMinute: at, atMinute: at, label: "before" };
    return {
      fromMinute: Math.max(0, at - 60),
      toMinute: Math.min(24 * 60, at + 90),
      atMinute: at,
      label: "exact",
    };
  }
  return period ? toWindow(period) : null;
}

const toWindow = (p: (typeof PERIODS)[number]): TimeWindow => ({
  fromMinute: p[2],
  toMinute: p[3],
  label: p[0],
});

/* ---------- Numbers, counts, money ---------- */

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  chhah: 6,
  saat: 7,
  aath: 8,
  aat: 8,
  nau: 9,
  nav: 9,
  das: 10,
  be: 2,
  bey: 2,
  tran: 3,
  tranh: 3,
  cha: 6,
  chha: 6,
  એક: 1,
  બે: 2,
  ત્રણ: 3,
  ચાર: 4,
  પાંચ: 5,
  છ: 6,
  સાત: 7,
  આઠ: 8,
  નવ: 9,
  દસ: 10,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  छह: 6,
  छः: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  ...lexNumbers(),
};
const COUNT_NOUNS = `(?:tickets?|tikit|tikat|seats?|jan|jana|jane|log|logo|people|persons?|adults?|ppl|recliners?|prime|classic|રિક્લાઇનર|પ્રાઇમ|ક્લાસિક|रिक्लाइनर|प्राइम|क्लासिक|ટિકિટ|ટિકીટ|સીટ|સીટો|જણ|જણા|લોકો|टिकट|टिकटें|सीट|सीटें|लोग|लोगों|${lexWords("countNouns").map(escape).join("|")})`;

/** A bare number word ("don", "இரண்டு") → its value. */
export const numberWord = (input: string): number | null =>
  NUMBER_WORDS[lower(input).trim()] ?? null;

/** "How much do tickets cost?" is English, not the Hindi "do" (two). */
const ENGLISH_DO =
  /\b(?:how|what|when|where|which|why|who)\b[^.?!]*?\bdo\b|\bdo (?:you|i|we|they)\b/g;

export function parseCount(input: string): number | null {
  const t = lower(input);
  const people = [
    ...t.matchAll(
      /(\d{1,2})\s*(?:adults?|kids?|child(?:ren)?|bachch?[ae]|bade|seniors?|elders?)\b/g,
    ),
  ];
  if (people.length > 1) {
    const n = people.reduce((sum, m) => sum + Number(m[1]), 0);
    if (n <= 10) return n;
  }
  const word = Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const re = new RegExp(
    `(?:^|[^\\p{L}\\d])(?:(\\d{1,2})\\s*|(${word})\\s+)(?:\\p{L}+\\s+)?${COUNT_NOUNS}`,
    "u",
  );
  const m = t.replace(ENGLISH_DO, " ").match(re);
  if (m) {
    const n = m[1] ? Number(m[1]) : NUMBER_WORDS[m[2]];
    if (n >= 1 && n <= 20) return n;
  }
  if (/\b(just me|only me|by myself|akela|akeli|ekla)\b/.test(t)) return 1;
  if (
    /\b(both of us|me and my (wife|husband|girlfriend|boyfriend|friend|mom|dad|partner))\b/.test(t)
  )
    return 2;
  const f =
    t.match(/\b(?:family|group|party) of (\d{1,2})\b/) ??
    t.match(/\bfor\s+(\d{1,2})\b/) ??
    t.match(/\b(\d{1,2})\s*(?:of us|jan|jana)\b/);
  if (f) {
    const n = Number(f[1]);
    if (n >= 1 && n <= 20) return n;
  }
  return null;
}

/** "so rupiya", "do sau", "₹300", "500 rs", "paanch so" → paise. */
export function parseMoney(input: string): number | null {
  const t = lower(input);
  const num =
    t.match(/(?:₹|rs\.?|inr)\s*(\d[\d,]*)/) ??
    t.match(/(\d[\d,]*)\s*(?:₹|rs\b|rupees?|rupiya|rupaye|rupiye|rupya|રૂપિયા|रुपये|रुपए)/);
  if (num) return Number(num[1].replace(/,/g, "")) * 100;
  const w = t.match(
    /(?:(?<![\p{L}\p{M}])(\p{L}[\p{L}\p{M}]*)\s+)?(?<![\p{L}\p{M}])(so|sau|sow|સો|सौ|hazaar|hazar|hajar|હજાર|हज़ार|हजार)(?![\p{L}\p{M}])\s*(rupiya|rupaye|rupees?|rupya|rs|રૂપિયા|रुपये)?/u,
  );
  if (w && (w[1] in NUMBER_WORDS || w[3] || !/^(so|sow)$/.test(w[2]))) {
    const mult = /^(so|sau|sow|સો|सौ)$/.test(w[2]) ? 100 : 1000;
    const k = w[1] && NUMBER_WORDS[w[1]] ? NUMBER_WORDS[w[1]] : 1;
    return k * mult * 100;
  }
  return null;
}

/* ---------- Domain words ---------- */

export function parseCategory(input: string): SeatCategory | null {
  const t = lower(input);
  if (/recliner|reclin|રિક્લાઇનર|रिक्लाइनर|lounger/.test(t)) return "recliner";
  if (/wheel\s*chair|wheelchair|વ્હીલચેર|व्हीलचेयर/.test(t)) return "wheelchair";
  if (/\bprime\b|premium|પ્રાઇમ|प्राइम/.test(t)) return "prime";
  if (/\bclassic\b|\bnormal\b|ક્લાસિક|क्लासिक/.test(t)) return "classic";
  return null;
}

export function parseFormat(input: string): FilmFormat | null {
  const t = lower(input);
  if (/vistara|imax|large format|big screen/.test(t)) return "vistara";
  if (/rumble|4dx|4 dx|motion seat/.test(t)) return "rumble";
  if (/\blaser\b/.test(t)) return "laser";
  if (/\b3d\b|3-d/.test(t)) return "3d";
  if (/\b2d\b/.test(t)) return "2d";
  return null;
}

const CITY_WORDS: [string, string[]][] = [
  ["ahmedabad", ["ahmedabad", "amdavad", "ahemdabad", "ahmdabad", "amd", "અમદાવાદ", "अहमदाबाद"]],
  ["surat", ["surat", "સુરત", "सूरत"]],
  ["vadodara", ["vadodara", "baroda", "vadodra", "વડોદરા", "वडोदरा", "बड़ौदा"]],
  ["rajkot", ["rajkot", "રાજકોટ", "राजकोट"]],
];

export function parseCity(input: string): string | null {
  const t = lower(input);
  for (const [slug, words] of CITY_WORDS) if (has(t, words)) return slug;
  return null;
}

export function parseLanguagePref(input: string): string | null {
  const t = lower(input);
  if (/gujarati|ગુજરાતી|गुजराती/.test(t)) return "Gujarati";
  if (/hindi|હિન્દી|हिंदी|हिन्दी/.test(t)) return "Hindi";
  if (/tamil|તમિલ|तमिल/.test(t)) return "Tamil";
  if (/english|અંગ્રેજી|अंग्रेज़ी|अंग्रेजी/.test(t)) return "English";
  return null;
}

export function parsePhone(input: string): string | null {
  const m = normaliseDigits(input).match(/(?<![\w+])(?:\+?91[\s-]*)?([6-9](?:[\s-]*\d){9})(?!\d)/);
  return m ? `+91${m[1].replace(/\D/g, "")}` : null;
}

export function parseEmail(input: string): string | null {
  return input.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0]?.toLowerCase() ?? null;
}

export function parseBookingCode(input: string): string | null {
  return (
    normaliseDigits(input)
      .toUpperCase()
      .match(/\bIV[A-HJ-NP-Z2-9]{5,6}\b/)?.[0] ?? null
  );
}

export function isAffirmative(input: string) {
  const t = lower(input).trim();
  return (
    /^(y|yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|go ahead|proceed|do it|pay|haan|ha|haa|han|hanji|haanji|ji|ji haan|theek hai|thik hai|kar do|kardo|chalo|barabar|bilkul|જી|હા|હાં|ચાલો|બરાબર|हाँ|हां|जी|ठीक है|कर दो)(?=$|[\s,.!?।])/u.test(
      t,
    ) || startsWithAny(t, lexWords("yes"))
  );
}

export function isNegative(input: string) {
  const t = lower(input).trim();
  return (
    /^(n|no|nope|nah|cancel that|stop|nahi|nahin|na|naa|nai|mat|rehne do|rehvado|rehva do|ના|નહીં|नहीं|ना)(?=$|[\s,.!?।])/u.test(
      t,
    ) || startsWithAny(t, lexWords("no"))
  );
}

/** Wants to cancel a booking (not "cancel that"). */
export const wantsCancellation = (input: string) =>
  /cancel|refund|radd|રદ|रद्द|કેન્સલ|कैंसल|paisa wapas|paise wapas|paisa pachha|પૈસા પાછા|पैसे वापस/.test(
    lower(input),
  ) || saysAny(input, "cancel");
export const wantsHuman = (input: string) =>
  /\b(human|agent|person|staff|manager|customer care|box office|real person|talk to someone|insaan|koi aadmi|manas|maanas)\b|માણસ|स्टाफ|इंसान|बॉक्स ऑफिस|કર્મચારી/.test(
    lower(input),
  ) || saysAny(input, "human");
export const wantsStartOver = (input: string) =>
  /^(start over|restart|reset|new chat|shuru se|fari thi|શરૂઆતથી|फिर से शुरू)/.test(
    lower(input).trim(),
  );
export const mentionsDispute = (input: string) =>
  /dispute|chargeback|fraud|scam|cheat|complaint|not (yet )?refunded|refund (not|nahi|nathi) (received|aaya|aavyu|mila)|refund nahi|consumer court|legal/.test(
    lower(input),
  );
