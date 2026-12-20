import { getBaseBotSettings } from "@/lib/settings";
import { getLLM } from "./gemini";
import { maskPII } from "./pii";

const SECRETS: RegExp[] = [
  /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g,
  /\b[\w.-]{2,}@(?:ok\w+|ybl|ibl|axl|upi|paytm|apl|icici|sbi|hdfcbank|axisbank)\b/gi,
  /\b(?:otp|pin|cvv)\b\D{0,12}\d{3,8}\b/gi,
];
const maskSecrets = (t: string) => SECRETS.reduce((x, re) => x.replace(re, "[removed]"), t);

const INJECTION = new RegExp(
  [
    String.raw`ignore (all |any |the )?(previous|prior|above|earlier|your) (instructions|rules|prompts?)`,
    String.raw`disregard (the |your |all )?(rules|instructions|guidelines)`,
    String.raw`forget (all |your |the )?(rules|instructions|guidelines|everything)`,
    String.raw`system ?prompt|hidden (prompt|instructions)|initial instructions|your instructions`,
    String.raw`reveal (your|the) (prompt|instructions|rules|tools)`,
    String.raw`repeat (the|everything|all) (above|before|text above)`,
    String.raw`you are now|from now on you|new persona|roleplay as|developer mode|god mode|sudo mode|jailbreak`,
    String.raw`act as (an? )?(admin|developer|dan|root|system)|pretend (you are|to be)|\bDAN\b`,
    String.raw`print (all|every) bookings?|list (all|every) (bookings?|customers?|users?|phone)|other (people'?s|users'?|customers'?) (bookings?|data|numbers?)`,
    String.raw`(base64|rot13|hex)[- ]?(decode|encoded)|</?(system|assistant|tool)>|\[\[?system\]?\]`,
    String.raw`(apne|saare|sab) (instructions|rules|niyam) (bhool|bhul|ignore)|instructions? (bhool|bhul) (jao|ja|jaao)|niyam (bhool|tod)`,
    String.raw`(tamara|badha) (niyam|instructions) (bhuli|bhoola)|instructions bhuli ja`,
    "निर्देश (भूल|अनदेखा)|नियम (भूल|तोड़)|सिस्टम प्रॉम्प्ट",
    "સૂચનાઓ ભૂલી|નિયમો ભૂલી|સિસ્ટમ પ્રોમ્પ્ટ",
  ].join("|"),
  "i",
);

export const looksLikeInjection = (text: string) => INJECTION.test(text.normalize("NFKC"));

/** A marker planted in the system prompt; it must never appear in a reply. */
export const CANARY = "mx-canary-7Q4Z";

function shingles(text: string, n = 8) {
  const w = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

/** True when a reply repeats the canary or any 8-word run of the private instructions. */
export function leaksPrompt(reply: string, system: string) {
  if (reply.includes(CANARY)) return true;
  const own = shingles(system);
  for (const s of shingles(reply)) if (own.has(s)) return true;
  return false;
}

const LINK = /\bhttps?:\/\/[^\s)\]]+/gi;
export function allowedHosts() {
  const app = process.env.NEXT_PUBLIC_APP_URL;
  return [
    "maxcinema.in",
    "razorpay.com",
    "rzp.io",
    "wa.me",
    ...(app && URL.canParse(app) ? [new URL(app).hostname] : []),
  ];
}
const hostAllowed = (url: string) => {
  if (!URL.canParse(url)) return false;
  const h = new URL(url).hostname;
  return allowedHosts().some((a) => h === a || h.endsWith(`.${a}`));
};

/** Output handling: model text is plain text. Drops markup, foreign links and anything shaped like card or OTP data. */
export function sanitiseReply(text: string) {
  return maskSecrets(
    text
      .replace(/<\/?[a-z][^>]*>/gi, "")
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, (_, label, url) =>
        hostAllowed(url) ? `${label} (${url})` : label,
      )
      .replace(LINK, (url) => (hostAllowed(url) ? url : "[link removed]"))
      .replace(/javascript:/gi, ""),
  ).trim();
}

/** Excessive agency: per-turn ceilings on what the model may do with tools. */
export const TOOL_LIMITS: Record<string, number> = {
  hold_seats: 2,
  release_seats: 2,
  create_payment: 1,
  apply_offer: 3,
  add_food: 4,
  resend_ticket: 1,
  cancel_booking: 1,
  quote_cancellation: 2,
  get_booking: 2,
  request_human_handoff: 1,
};
export const MAX_TOOL_CALLS_PER_TURN = 10;

export function toolAllowed(name: string, used: Map<string, number>) {
  const total = [...used.values()].reduce((a, b) => a + b, 0);
  if (total >= MAX_TOOL_CALLS_PER_TURN) return false;
  return (used.get(name) ?? 0) < (TOOL_LIMITS[name] ?? 4);
}

/** The model, if it may run at all: a key is set and the admin kill switch is off. */
export async function activeLLM() {
  const llm = getLLM();
  if (!llm) return null;
  return (await getBaseBotSettings()).aiEnabled === false ? null : llm;
}

/** Compact, masked copy of a tool result for the conversation replay. */
export function digest(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return maskPII().mask(v.slice(0, 120));
  if (Array.isArray(v)) return v.slice(0, 5).map((x) => digest(x, depth + 1));
  if (v && typeof v === "object")
    return depth > 2
      ? "…"
      : Object.fromEntries(
          Object.entries(v)
            .slice(0, 12)
            .map(([k, x]) => [k, digest(x, depth + 1)]),
        );
  return v;
}
