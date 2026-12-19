import { istMinuteOfDay } from "@/lib/time";

const TIME =
  /(?<![\d₹.,])(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|baje|bje|vaage|vage|vagye|बजे|વાગ્યે|વાગે)(?![a-z])|(?<![\d₹.,:])(\d{1,2}):(\d{2})(?![\d:])/gi;
const PRICE =
  /(?:₹|\brs\.?|\binr)\s?(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)|(\d{1,3}(?:,\d{2,3})*|\d+)\s?(?:rupees|rupaye|rupiya|rupiye|रुपये|रुपए|રૂપિયા)/gi;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** A time as minutes after midnight. `ambiguous` means no am/pm, so the 12-hour twin also counts. */
interface Clock {
  minute: number;
  ambiguous: boolean;
  text: string;
}

export function timesIn(text: string): Clock[] {
  const out: Clock[] = [];
  for (const m of text.matchAll(TIME)) {
    const h = Number(m[1] ?? m[4]);
    const min = Number(m[2] ?? m[5] ?? 0);
    const suffix = (m[3] ?? "").toLowerCase().replace(/\./g, "");
    if (h > 23 || min > 59) continue;
    if (suffix === "am" || suffix === "pm") {
      if (h < 1 || h > 12) continue;
      out.push({
        minute: ((h % 12) + (suffix === "pm" ? 12 : 0)) * 60 + min,
        ambiguous: false,
        text: m[0],
      });
    } else out.push({ minute: h * 60 + min, ambiguous: h <= 12, text: m[0] });
  }
  return out;
}

export function pricesIn(text: string): { paise: number; text: string }[] {
  return [...text.matchAll(PRICE)].map((m) => ({
    paise: Math.round(Number((m[1] ?? m[2]).replace(/,/g, "")) * 100),
    text: m[0],
  }));
}

export interface Facts {
  minutes: Set<number>;
  paise: Set<number>;
}

/** Every time and amount found in tool data, cards and the user's own words. */
export function collectFacts(sources: unknown[]): Facts {
  const facts: Facts = { minutes: new Set(), paise: new Set() };
  const walk = (v: unknown, key = ""): void => {
    if (v == null) return;
    if (typeof v === "number") {
      if (/paise/i.test(key)) facts.paise.add(Math.round(v));
      else if (/price|total|amount|fee|refund/i.test(key)) facts.paise.add(Math.round(v * 100));
      return;
    }
    if (typeof v === "string") {
      if (ISO.test(v)) facts.minutes.add(istMinuteOfDay(v));
      for (const t of timesIn(v)) facts.minutes.add(t.minute);
      for (const p of pricesIn(v)) facts.paise.add(p.paise);
      return;
    }
    if (Array.isArray(v)) return v.forEach((x) => walk(x, key));
    if (typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  sources.forEach((s) => walk(s));
  return facts;
}

function priceKnown(p: number, f: Facts) {
  if (p === 0 || f.paise.has(p)) return true;
  for (const known of f.paise) for (let n = 2; n <= 10; n++) if (known * n === p) return true;
  return false;
}

const timeKnown = (t: Clock, f: Facts) =>
  f.minutes.has(t.minute) || (t.ambiguous && f.minutes.has((t.minute + 720) % 1440));

export interface GroundingResult {
  ok: boolean;
  text: string;
  /** What didn't match, for the replay and quality logs. */
  unsupported: string[];
  action: "pass" | "repaired" | "blocked";
}

/**
 * Every time and price in a reply must appear in the facts. Sentences that state an unsupported one are
 * dropped (repair); if nothing useful is left the reply is replaced with `fallback` (block).
 */
export function checkGrounding(reply: string, facts: Facts, fallback: string): GroundingResult {
  const unsupported: string[] = [];
  const sentences = reply.match(/[^.!?।。！？]+[.!?।。！？]*\s*/g) ?? [reply];
  const kept = sentences.filter((s) => {
    const bad = [
      ...timesIn(s)
        .filter((t) => !timeKnown(t, facts))
        .map((t) => t.text),
      ...pricesIn(s)
        .filter((p) => !priceKnown(p.paise, facts))
        .map((p) => p.text),
    ];
    unsupported.push(...bad);
    return bad.length === 0;
  });
  if (!unsupported.length) return { ok: true, text: reply, unsupported, action: "pass" };
  const text = kept.join("").trim();
  if (text.replace(/[^\p{L}]/gu, "").length >= 12)
    return { ok: false, text, unsupported, action: "repaired" };
  return { ok: false, text: fallback, unsupported, action: "blocked" };
}
