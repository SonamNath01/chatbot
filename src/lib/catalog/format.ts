import { formatINR } from "@/lib/money";

type Loc = "en" | "hi" | "gu";
const TZ = "Asia/Kolkata";
const INTL: Record<Loc, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };
const cache = new Map<string, Intl.DateTimeFormat>();
const dtf = (loc: string, o: Intl.DateTimeFormatOptions) => {
  const k = loc + JSON.stringify(o);
  if (!cache.has(k)) cache.set(k, new Intl.DateTimeFormat(loc, { timeZone: TZ, ...o }));
  return cache.get(k)!;
};
const asDate = (d: Date | string | number) =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(`${d}T12:00:00+05:30`)
    : new Date(d);

/** Indian formats in every language: ₹1,250 · 20 Dec · 8:00 pm. */
export const inr = (paise: number) => formatINR(paise, { whole: paise % 100 === 0 });
export const time12 = (d: Date | string | number) =>
  dtf("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).format(asDate(d));
export const dayMonth = (d: Date | string | number, l: Loc = "en") =>
  dtf(INTL[l], { day: "numeric", month: "short" }).format(asDate(d));
export const dayMonthYear = (d: Date | string | number, l: Loc = "en") =>
  dtf(INTL[l], { day: "numeric", month: "short", year: "numeric" }).format(asDate(d));
export const monthYear = (d: Date | string | number, l: Loc = "en") =>
  dtf(INTL[l], { month: "long", year: "numeric" }).format(asDate(d));
export const weekday = (d: Date | string | number, l: Loc = "en") =>
  dtf(INTL[l], { weekday: "short" }).format(asDate(d));
export const count = (n: number) => new Intl.NumberFormat("en-IN").format(n);
/** "21:30" → "9:30 pm". */
export const clock12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
